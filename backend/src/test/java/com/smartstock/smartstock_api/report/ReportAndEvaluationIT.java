package com.smartstock.smartstock_api.report;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.forecast.DailyUsage;
import com.smartstock.smartstock_api.forecast.DailyUsageRepository;
import com.smartstock.smartstock_api.forecast.ForecastEvaluationResponse;
import com.smartstock.smartstock_api.forecast.ForecastEvaluationService;
import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.stock.CreateStockMovementRequest;
import com.smartstock.smartstock_api.stock.StockMovementType;
import com.smartstock.smartstock_api.stock.StockService;
import com.smartstock.smartstock_api.supplier.Supplier;
import com.smartstock.smartstock_api.supplier.SupplierItem;
import com.smartstock.smartstock_api.supplier.SupplierItemRepository;
import com.smartstock.smartstock_api.supplier.SupplierRepository;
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
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class ReportAndEvaluationIT {

    private static final ZoneId KUALA_LUMPUR = ZoneId.of("Asia/Kuala_Lumpur");

    @Autowired ReportService reportService;
    @Autowired ForecastEvaluationService evaluationService;
    @Autowired UserRepository userRepository;
    @Autowired ItemRepository itemRepository;
    @Autowired SupplierRepository supplierRepository;
    @Autowired SupplierItemRepository supplierItemRepository;
    @Autowired DailyUsageRepository dailyUsageRepository;
    @Autowired StockService stockService;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JdbcTemplate jdbcTemplate;

    private User staff;
    private Item chicken;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("""
                TRUNCATE forecast_evaluations, daily_usage, stock_movements, po_items,
                         purchase_orders, supplier_items, suppliers, items, categories
                RESTART IDENTITY CASCADE
                """);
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
        chicken.setNameMs("Ayam");
        chicken.setUnit("kg");
        chicken.setPerishable(true);
        chicken.setQuantity(new BigDecimal("10.000"));
        chicken.setSafetyStock(new BigDecimal("2.000"));
        chicken.setReviewDays(7);
        chicken.setActive(true);
        chicken = itemRepository.saveAndFlush(chicken);

        Supplier supplier = new Supplier();
        supplier.setName("Fresh Poultry");
        supplier.setActive(true);
        supplier = supplierRepository.saveAndFlush(supplier);

        SupplierItem price = new SupplierItem();
        price.setSupplier(supplier);
        price.setItem(chicken);
        price.setUnitPrice(new BigDecimal("10.00"));
        price.setLeadTimeDays(2);
        price.setPackSize(BigDecimal.ONE);
        price.setMinOrderQty(BigDecimal.ZERO);
        price.setPreferred(true);
        supplierItemRepository.saveAndFlush(price);
    }

    @Test
    void wasteReportAddsUpByReasonAndDay() {
        record(StockMovementType.WASTE, "2", "SPOILED", null);
        record(StockMovementType.WASTE, "1", "DROPPED", null);

        LocalDate today = LocalDate.now(KUALA_LUMPUR);
        WasteReportResponse report = reportService.waste(today, today);

        assertThat(report.totalQty()).isEqualByComparingTo("3");
        assertThat(report.totalValue()).isEqualByComparingTo("30.00");
        assertThat(report.byReason()).extracting(ReportSummaryResponse.WasteReasonRow::reasonCode)
                .containsExactly("DROPPED", "SPOILED");
        assertThat(report.byDay()).singleElement()
                .satisfies(day -> {
                    assertThat(day.date()).isEqualTo(today);
                    assertThat(day.quantity()).isEqualByComparingTo("3");
                    assertThat(day.value()).isEqualByComparingTo("30.00");
                });
    }

    @Test
    void summaryReflectsStockValueWasteAndLowStock() {
        record(StockMovementType.WASTE, "2", "SPOILED", null);

        ReportSummaryResponse summary = reportService.summary();

        // 10 - 2 = 8 kg at RM 10 = RM 80, waste RM 20.
        assertThat(summary.stockValue()).isEqualByComparingTo("80.00");
        assertThat(summary.wasteQtyThisMonth()).isEqualByComparingTo("2");
        assertThat(summary.wasteValueThisMonth()).isEqualByComparingTo("20.00");
        assertThat(summary.lowStockCount()).isZero();
    }

    @Test
    void expiringListsDeliveriesWithinThreeDays() {
        LocalDate today = LocalDate.now(KUALA_LUMPUR);
        record(StockMovementType.IN, "4", null, today.plusDays(2));

        List<ExpiringItemResponse> expiring = reportService.expiring();

        assertThat(expiring).singleElement()
                .satisfies(row -> {
                    assertThat(row.itemId()).isEqualTo(chicken.getId());
                    assertThat(row.quantity()).isEqualByComparingTo("4");
                    assertThat(row.expiryDate()).isEqualTo(today.plusDays(2));
                });
    }

    @Test
    void forecastEvaluationScoresThreeMethodsOnHistory() {
        LocalDate today = LocalDate.now(KUALA_LUMPUR);
        for (int i = 30; i >= 1; i--) {
            DailyUsage row = new DailyUsage();
            row.setItemId(chicken.getId());
            row.setUsageDate(today.minusDays(i));
            row.setUsageQty(new BigDecimal(5 + (i % 3)));
            row.setWeekday((short) row.getUsageDate().getDayOfWeek().getValue());
            dailyUsageRepository.save(row);
        }
        dailyUsageRepository.flush();

        List<ForecastEvaluationResponse> results = evaluationService.evaluate();

        assertThat(results).hasSize(3);
        assertThat(results).extracting(ForecastEvaluationResponse::method)
                .containsExactly("SMA7", "SMA14", "SAME_WEEKDAY");
        assertThat(results).allSatisfy(row -> {
            assertThat(row.mae()).isNotNull();
            assertThat(row.mae().signum()).isGreaterThanOrEqualTo(0);
            assertThat(row.itemName()).isEqualTo("Chicken");
        });
        assertThat(evaluationService.latest()).hasSize(3);
    }

    @Test
    void evaluationSkipsItemsWithoutEnoughHistory() {
        assertThat(evaluationService.evaluate()).isEmpty();
    }

    private void record(StockMovementType type, String quantity, String reason, LocalDate expiry) {
        stockService.record(new CreateStockMovementRequest(
                chicken.getId(), type, new BigDecimal(quantity), reason, null, expiry),
                staff.getId());
    }
}
