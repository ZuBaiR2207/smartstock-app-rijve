package com.smartstock.smartstock_api.stock;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.auth.AuthService;
import com.smartstock.smartstock_api.common.BusinessException;
import com.smartstock.smartstock_api.common.ConflictException;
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
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class StockServiceIT {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired ItemRepository itemRepository;
    @Autowired StockMovementRepository stockMovementRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired AuthService authService;
    @Autowired StockService stockService;
    @Autowired JdbcTemplate jdbcTemplate;

    private User staff;
    private Item chicken;
    private String staffToken;

    @BeforeEach
    void setUp() {
        // stock_movements rows can never be deleted, so reset the test schema instead.
        jdbcTemplate.execute("TRUNCATE stock_movements, items, categories RESTART IDENTITY CASCADE");
        userRepository.deleteAll();

        user("Manager", "manager@example.com", Role.MANAGER);
        staff = user("Staff", "staff@example.com", Role.STAFF);
        staffToken = authService.login("staff@example.com", "Password123!").token();
        chicken = item("CHK-01", "Chicken", "Ayam", "kg", true, "2");
    }

    @Test
    void receivingIncreasesStockAndRecordsWhoDidIt() {
        StockMovementResponse response = record(chicken.getId(), StockMovementType.IN, "5",
                null, LocalDate.now().plusDays(3));

        assertThat(response.quantityBefore()).isEqualByComparingTo("2");
        assertThat(response.quantityAfter()).isEqualByComparingTo("7");
        assertThat(response.unit()).isEqualTo("kg");
        assertThat(response.userName()).isEqualTo("Staff");
        assertThat(quantityOf(chicken)).isEqualByComparingTo("7");

        StockMovement saved = stockMovementRepository.findByItemIdOrderByIdDesc(chicken.getId()).get(0);
        assertThat(saved.getType()).isEqualTo(StockMovementType.IN);
        assertThat(saved.getQuantity()).isEqualByComparingTo("5");
        assertThat(saved.getQuantityAfter()).isEqualByComparingTo("7");
        assertThat(saved.getUser().getId()).isEqualTo(staff.getId());
    }

    @Test
    void usageDecreasesStock() {
        StockMovementResponse response = record(chicken.getId(), StockMovementType.USAGE, "2",
                null, null);

        assertThat(response.quantity()).isEqualByComparingTo("-2");
        assertThat(response.quantityAfter()).isEqualByComparingTo("0");
        assertThat(quantityOf(chicken)).isEqualByComparingTo("0");
    }

    @Test
    void usageMoreThanStockReturns409AndLeavesStockUnchanged() {
        assertThatThrownBy(() -> record(chicken.getId(), StockMovementType.USAGE, "5", null, null))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Only 2 kg left");

        assertThat(quantityOf(chicken)).isEqualByComparingTo("2");
        assertThat(stockMovementRepository.count()).isZero();
    }

    @Test
    void wasteWithoutReasonReturns400() {
        assertThatThrownBy(() -> record(chicken.getId(), StockMovementType.WASTE, "1", null, null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("reason");

        assertThat(stockMovementRepository.count()).isZero();
    }

    @Test
    void wasteWithUnknownReasonReturns400() {
        assertThatThrownBy(() -> record(chicken.getId(), StockMovementType.WASTE, "1", "BAD_LUCK", null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Unknown waste reason");
    }

    @Test
    void wasteWithReasonIsAccepted() {
        StockMovementResponse response = record(chicken.getId(), StockMovementType.WASTE, "1",
                "SPOILED", null);

        assertThat(response.reasonCode()).isEqualTo("SPOILED");
        assertThat(response.quantityAfter()).isEqualByComparingTo("1");
    }

    @Test
    void perishableReceivingRequiresExpiryDate() {
        assertThatThrownBy(() -> record(chicken.getId(), StockMovementType.IN, "1", null, null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("expiry date");

        assertThat(quantityOf(chicken)).isEqualByComparingTo("2");
    }

    @Test
    void nonPerishableReceivingDoesNotRequireExpiryDate() {
        Item rice = item("RIC-01", "Rice", "Beras", "kg", false, "0");

        StockMovementResponse response = record(rice.getId(), StockMovementType.IN, "10", null, null);

        assertThat(response.quantityAfter()).isEqualByComparingTo("10");
        assertThat(response.expiryDate()).isNull();
    }

    @Test
    void adjustIsRejectedUntilTheStockCountScreenExists() {
        assertThatThrownBy(() -> record(chicken.getId(), StockMovementType.ADJUST, "1", "COUNT", null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("stock count");
    }

    @Test
    void inactiveItemCannotReceiveStock() {
        chicken.setActive(false);
        itemRepository.saveAndFlush(chicken);

        assertThatThrownBy(() -> record(chicken.getId(), StockMovementType.IN, "1", null, null))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("no longer active");
    }

    @Test
    void movementRowsAndNegativeStockAreRefusedByTheDatabase() {
        record(chicken.getId(), StockMovementType.IN, "1", null, LocalDate.now().plusDays(1));

        assertThatThrownBy(() -> jdbcTemplate.update("UPDATE stock_movements SET quantity = 1"))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM stock_movements"))
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE items SET quantity = -1 WHERE id = " + chicken.getId()))
                .isInstanceOf(DataAccessException.class);
    }

    @Test
    void endpointRecordsUsageForStaff() throws Exception {
        mockMvc.perform(post("/api/stock-movements")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId":%d,"type":"USAGE","quantity":1}
                                """.formatted(chicken.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("USAGE"))
                .andExpect(jsonPath("$.quantityAfter").value(1));

        assertThat(quantityOf(chicken)).isEqualByComparingTo("1");
    }

    @Test
    void endpointRejectsUnknownFieldsAndMissingQuantity() throws Exception {
        mockMvc.perform(post("/api/stock-movements")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId":%d,"type":"USAGE"}
                                """.formatted(chicken.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.quantity").exists());
    }

    @Test
    void unauthenticatedRequestGets401() throws Exception {
        mockMvc.perform(post("/api/stock-movements")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId":%d,"type":"USAGE","quantity":1}
                                """.formatted(chicken.getId())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void concurrentUsageStopsAtZero() throws Exception {
        Item rice = item("RIC-01", "Rice", "Beras", "kg", false, "5");
        int attempts = 10;

        ExecutorService pool = Executors.newFixedThreadPool(attempts);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger accepted = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();
        List<Future<?>> futures = new ArrayList<>();

        for (int i = 0; i < attempts; i++) {
            futures.add(pool.submit(() -> {
                try {
                    start.await();
                    stockService.record(
                            new CreateStockMovementRequest(rice.getId(), StockMovementType.USAGE,
                                    new BigDecimal("1"), null, null, null),
                            staff.getId());
                    accepted.incrementAndGet();
                } catch (ConflictException ex) {
                    rejected.incrementAndGet();
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
                return null;
            }));
        }

        start.countDown();
        for (Future<?> future : futures) {
            future.get(60, TimeUnit.SECONDS);
        }
        pool.shutdown();

        assertThat(accepted.get()).isEqualTo(5);
        assertThat(rejected.get()).isEqualTo(5);
        assertThat(quantityOf(rice)).isEqualByComparingTo("0");
    }

    private StockMovementResponse record(Long itemId, StockMovementType type, String quantity,
                                        String reason, LocalDate expiry) {
        return stockService.record(
                new CreateStockMovementRequest(itemId, type, new BigDecimal(quantity),
                        reason, null, expiry),
                staff.getId());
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

    private Item item(String sku, String nameEn, String nameMs, String unit,
                      boolean perishable, String quantity) {
        Item item = new Item();
        item.setSku(sku);
        item.setNameEn(nameEn);
        item.setNameMs(nameMs);
        item.setUnit(unit);
        item.setPerishable(perishable);
        item.setQuantity(new BigDecimal(quantity));
        item.setSafetyStock(BigDecimal.ZERO);
        item.setReviewDays(7);
        item.setActive(true);
        return itemRepository.save(item);
    }
}
