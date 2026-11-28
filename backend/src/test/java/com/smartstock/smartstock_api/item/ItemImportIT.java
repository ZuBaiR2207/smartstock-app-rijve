package com.smartstock.smartstock_api.item;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.common.ConflictException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class ItemImportIT {

    private static final String HEADER =
            "sku,name_en,name_ms,unit,category,perishable,safety_stock,target_level,review_days\n";

    @Autowired ItemService itemService;
    @Autowired ItemRepository itemRepository;
    @Autowired JdbcTemplate jdbcTemplate;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE stock_movements, po_items, purchase_orders, items, categories RESTART IDENTITY CASCADE");
    }

    @Test
    void validRowsAreImported() {
        ItemImportResponse response = itemService.importCsv(csv(
                HEADER
                        + "CHK-01,Chicken,Ayam,kg,,true,2,10,7\n"
                        + "RIC-01,Rice,Beras,kg,,false,5,,7\n"));

        assertThat(response.imported()).isEqualTo(2);
        assertThat(response.errors()).isEmpty();
        assertThat(itemRepository.findBySku("CHK-01").orElseThrow().isPerishable()).isTrue();
        assertThat(itemRepository.findBySku("RIC-01").orElseThrow().getTargetLevel()).isNull();
    }

    @Test
    void badRowsAreReportedWithLineNumbersAndGoodRowsStillSave() {
        ItemImportResponse response = itemService.importCsv(csv(
                HEADER
                        + "CHK-01,Chicken,Ayam,kg,,true,2,10,7\n"
                        + "BAD-01,,,kg,,false,0,,7\n"
                        + "BAD-02,Eggs,Telur,kg,,maybe,0,,7\n"));

        assertThat(response.imported()).isEqualTo(1);
        assertThat(response.errors()).hasSize(2);
        assertThat(response.errors()).extracting(ItemImportResponse.RowError::line)
                .containsExactly(3, 4);
        assertThat(itemRepository.findBySku("BAD-01")).isEmpty();
    }

    @Test
    void duplicateSkuInTheFileIsReported() {
        ItemImportResponse response = itemService.importCsv(csv(
                HEADER
                        + "CHK-01,Chicken,Ayam,kg,,false,0,,7\n"
                        + "chk-01,Chicken again,Ayam,kg,,false,0,,7\n"));

        assertThat(response.imported()).isEqualTo(1);
        assertThat(response.errors()).singleElement()
                .satisfies(error -> assertThat(error.message()).contains("twice"));
    }

    @Test
    void aDifferentHeaderRejectsTheWholeFile() {
        assertThatThrownBy(() -> itemService.importCsv(csv("name,qty\nChicken,10\n")))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("header");

        assertThat(itemRepository.count()).isZero();
    }

    @Test
    void quotedValuesWithCommasAreRead() {
        ItemImportResponse response = itemService.importCsv(csv(
                HEADER + "CHK-01,\"Chicken, whole\",Ayam,kg,,false,0,,7\n"));

        assertThat(response.imported()).isEqualTo(1);
        assertThat(itemRepository.findBySku("CHK-01").orElseThrow().getNameEn())
                .isEqualTo("Chicken, whole");
    }

    private MockMultipartFile csv(String content) {
        return new MockMultipartFile("file", "items.csv", "text/csv",
                content.getBytes(StandardCharsets.UTF_8));
    }
}
