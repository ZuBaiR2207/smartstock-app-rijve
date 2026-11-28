package com.smartstock.smartstock_api.stock;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.auth.AuthService;
import com.smartstock.smartstock_api.common.BusinessException;
import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.user.Role;
import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class StockCountAndHistoryIT {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired ItemRepository itemRepository;
    @Autowired StockService stockService;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired AuthService authService;
    @Autowired JdbcTemplate jdbcTemplate;

    private User manager;
    private User staff;
    private Item chicken;
    private String managerToken;
    private String staffToken;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE stock_movements, items, categories RESTART IDENTITY CASCADE");
        userRepository.deleteAll();

        manager = user("Manager", "manager@example.com", Role.MANAGER);
        staff = user("Staff", "staff@example.com", Role.STAFF);
        managerToken = authService.login("manager@example.com", "Password123!").token();
        staffToken = authService.login("staff@example.com", "Password123!").token();

        chicken = new Item();
        chicken.setSku("CHK-01");
        chicken.setNameEn("Chicken");
        chicken.setNameMs("Ayam");
        chicken.setUnit("kg");
        chicken.setPerishable(false);
        chicken.setQuantity(new BigDecimal("10.000"));
        chicken.setSafetyStock(new BigDecimal("2.000"));
        chicken.setReviewDays(7);
        chicken.setActive(true);
        chicken = itemRepository.saveAndFlush(chicken);
    }

    @Test
    void countCorrectsStockWithASignedAdjustment() {
        StockMovementResponse response = stockService.recordCount(
                new StockCountRequest(chicken.getId(), new BigDecimal("7"), "COUNT", "Shelf count"), manager.getId());

        assertThat(response.type()).isEqualTo(StockMovementType.ADJUST);
        assertThat(response.quantity()).isEqualByComparingTo("-3");
        assertThat(response.quantityBefore()).isEqualByComparingTo("10");
        assertThat(response.quantityAfter()).isEqualByComparingTo("7");
        assertThat(response.reasonCode()).isEqualTo("COUNT");
        assertThat(response.userName()).isEqualTo("Manager");
        assertThat(quantityOf(chicken)).isEqualByComparingTo("7");
    }

    @Test
    void countingUpAlsoWorks() {
        StockMovementResponse response = stockService.recordCount(
                new StockCountRequest(chicken.getId(), new BigDecimal("12.5"), "COUNT", null), manager.getId());

        assertThat(response.quantity()).isEqualByComparingTo("2.5");
        assertThat(quantityOf(chicken)).isEqualByComparingTo("12.5");
    }

    @Test
    void countThatMatchesTheSystemIsRejected() {
        assertThatThrownBy(() -> stockService.recordCount(
                new StockCountRequest(chicken.getId(), new BigDecimal("10"), "COUNT", null), manager.getId()))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("nothing to adjust");

        assertThat(quantityOf(chicken)).isEqualByComparingTo("10");
    }

    @Test
    void staffCannotCountStockOverHttp() throws Exception {
        mockMvc.perform(post("/api/stock-counts")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId":%d,"countedQuantity":7,"reasonCode":"COUNT"}
                                """.formatted(chicken.getId())))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/stock-counts")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId":%d,"countedQuantity":7,"reasonCode":"COUNT"}
                                """.formatted(chicken.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("ADJUST"))
                .andExpect(jsonPath("$.quantityAfter").value(7));
    }

    @Test
    void countNeedsAReason() throws Exception {
        mockMvc.perform(post("/api/stock-counts")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId":%d,"countedQuantity":7}
                                """.formatted(chicken.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.reasonCode").exists());
    }

    @Test
    void historyCanBeFilteredByItemAndType() throws Exception {
        stockService.record(new CreateStockMovementRequest(chicken.getId(), StockMovementType.USAGE,
                new BigDecimal("1"), null, null, null), staff.getId());
        stockService.record(new CreateStockMovementRequest(chicken.getId(), StockMovementType.IN,
                new BigDecimal("2"), null, null, null), manager.getId());

        mockMvc.perform(get("/api/stock-movements")
                        .param("itemId", chicken.getId().toString())
                        .param("type", "IN")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].type").value("IN"));

        mockMvc.perform(get("/api/stock-movements")
                        .param("mine", "true")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].userName").value("Staff"));
    }

    @Test
    void historyIsNewestFirstAndRespectsTheLimit() {
        for (int i = 0; i < 5; i++) {
            stockService.record(new CreateStockMovementRequest(chicken.getId(), StockMovementType.USAGE,
                    BigDecimal.ONE, null, null, null), staff.getId());
        }

        List<StockMovementResponse> history = stockService.history(chicken.getId(), null, null, 3);

        assertThat(history).hasSize(3);
        assertThat(history.get(0).id()).isGreaterThan(history.get(1).id());
        assertThat(history.get(0).quantityAfter()).isEqualByComparingTo("5");
    }

    private BigDecimal quantityOf(Item item) {
        return itemRepository.findById(item.getId()).orElseThrow().getQuantity();
    }

    private User user(String name, String email, Role role) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode("Password123!"));
        user.setRole(role);
        user.setActive(true);
        return userRepository.save(user);
    }
}
