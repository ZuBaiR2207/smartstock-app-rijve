package com.smartstock.smartstock_api.forecast;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.stock.CreateStockMovementRequest;
import com.smartstock.smartstock_api.stock.StockMovementType;
import com.smartstock.smartstock_api.stock.StockService;
import com.smartstock.smartstock_api.user.Role;
import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class DailyUsageJobIT {

    private static final ZoneId KUALA_LUMPUR = ZoneId.of("Asia/Kuala_Lumpur");

    @Autowired DailyUsageService dailyUsageService;
    @Autowired DailyUsageRepository dailyUsageRepository;
    @Autowired StockService stockService;
    @Autowired ItemRepository itemRepository;
    @Autowired UserRepository userRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JdbcTemplate jdbcTemplate;

    private User staff;
    private Item chicken;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE daily_usage, stock_movements, items, categories RESTART IDENTITY CASCADE");
        userRepository.deleteAll();

        staff = new User();
        staff.setName("Staff");
        staff.setEmail("staff@example.com");
        staff.setPasswordHash(passwordEncoder.encode("Password123!"));
        staff.setRole(Role.STAFF);
        staff.setActive(true);
        staff = userRepository.save(staff);

        chicken = new Item();
        chicken.setSku("CHK-01");
        chicken.setNameEn("Chicken");
        chicken.setUnit("kg");
        chicken.setQuantity(new BigDecimal("10.000"));
        chicken.setSafetyStock(BigDecimal.ZERO);
        chicken.setReviewDays(7);
        chicken.setActive(true);
        chicken = itemRepository.saveAndFlush(chicken);
    }

    @Test
    void aggregationUsesTheKualaLumpurDayAndIsIdempotent() {
        stockService.record(new CreateStockMovementRequest(
                chicken.getId(), StockMovementType.USAGE, new BigDecimal("2"), null, null, null),
                staff.getId());
        stockService.record(new CreateStockMovementRequest(
                chicken.getId(), StockMovementType.USAGE, new BigDecimal("1.5"), null, null, null),
                staff.getId());

        LocalDate today = LocalDate.now(KUALA_LUMPUR);
        dailyUsageService.aggregate(today);

        DailyUsage row = dailyUsageRepository
                .findByItemIdAndUsageDate(chicken.getId(), today)
                .orElseThrow();
        assertThat(row.getUsageQty()).isEqualByComparingTo("3.5");
        assertThat(row.getWeekday()).isEqualTo((short) today.getDayOfWeek().getValue());

        // Re-running for the same day updates the row instead of duplicating it.
        dailyUsageService.aggregate(today);

        assertThat(dailyUsageRepository.findAll()).hasSize(1);
        assertThat(dailyUsageRepository
                .findByItemIdAndUsageDate(chicken.getId(), today)
                .orElseThrow()
                .getUsageQty()).isEqualByComparingTo("3.5");
    }
}
