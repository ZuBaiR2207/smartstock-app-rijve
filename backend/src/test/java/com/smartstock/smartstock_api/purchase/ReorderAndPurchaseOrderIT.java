package com.smartstock.smartstock_api.purchase;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.common.ConflictException;
import com.smartstock.smartstock_api.forecast.DailyUsage;
import com.smartstock.smartstock_api.forecast.DailyUsageRepository;
import com.smartstock.smartstock_api.forecast.ForecastService;
import com.smartstock.smartstock_api.forecast.ReorderSuggestionResponse;
import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
import com.smartstock.smartstock_api.stock.StockMovement;
import com.smartstock.smartstock_api.stock.StockMovementRepository;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class ReorderAndPurchaseOrderIT {

    private static final ZoneId KUALA_LUMPUR = ZoneId.of("Asia/Kuala_Lumpur");

    @Autowired UserRepository userRepository;
    @Autowired ItemRepository itemRepository;
    @Autowired SupplierRepository supplierRepository;
    @Autowired SupplierItemRepository supplierItemRepository;
    @Autowired DailyUsageRepository dailyUsageRepository;
    @Autowired StockMovementRepository stockMovementRepository;
    @Autowired PurchaseOrderService purchaseOrderService;
    @Autowired ForecastService forecastService;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JdbcTemplate jdbcTemplate;

    private User manager;
    private User owner;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("""
                TRUNCATE stock_movements, po_items, purchase_orders, daily_usage,
                         supplier_items, suppliers, items, categories
                RESTART IDENTITY CASCADE
                """);
        userRepository.deleteAll();

        manager = user("Manager", "manager@example.com", Role.MANAGER);
        owner = user("Owner", "owner@example.com", Role.OWNER);
    }

    // ---- Forecast (F1, F5, F6) ----

    @Test
    void reorderPointAndSuggestionFollowTheFormula() {
        Item chicken = item("CHK-01", "Chicken", "kg", false, "30", "10", 3, null);
        Supplier supplier = supplier("Fresh Poultry");
        supplierItem(supplier, chicken, "12.50", 2, "5", "0", true);
        usage(chicken, "12", "10", "11", "9", "14", "20", "18");

        ReorderSuggestionResponse row = suggestionFor(chicken);

        assertThat(row.averageDailyUsage()).isEqualByComparingTo("13.4286");
        assertThat(row.reorderPoint()).isEqualByComparingTo("36.86");
        assertThat(row.suggestedQuantity()).isEqualByComparingTo("50.000");
        assertThat(row.enoughData()).isTrue();
        assertThat(row.supplierName()).isEqualTo("Fresh Poultry");
    }

    @Test
    void packRoundingGoesUpToWholePacks() {
        Item chicken = item("CHK-01", "Chicken", "kg", false, "30", "10", 3, null);
        Supplier supplier = supplier("Fresh Poultry");
        supplierItem(supplier, chicken, "12.50", 2, "2.5", "0", true);
        usage(chicken, "12", "10", "11", "9", "14", "20", "18");

        // target 77.143 - stock 30 = 47.143 -> 19 packs of 2.5
        assertThat(suggestionFor(chicken).suggestedQuantity()).isEqualByComparingTo("47.500");
    }

    @Test
    void minimumOrderQuantityIsRespected() {
        Item chicken = item("CHK-01", "Chicken", "kg", false, "60", "10", 7, null);
        Supplier supplier = supplier("Fresh Poultry");
        supplierItem(supplier, chicken, "12.50", 1, "1", "25", true);
        usage(chicken, "1", "1", "1", "1", "1", "1", "1");

        // target 9 - stock 60 is negative, so nothing is suggested at all
        assertThat(forecastService.suggestions()).isEmpty();

        Item dropped = itemRepository.findById(chicken.getId()).orElseThrow();
        dropped.setQuantity(new BigDecimal("8"));
        itemRepository.saveAndFlush(dropped);

        assertThat(suggestionFor(chicken).suggestedQuantity()).isEqualByComparingTo("25.000");
    }

    @Test
    void noUsageMeansNoSuggestion() {
        Item rice = item("RIC-01", "Rice", "kg", false, "100", "20", 7, null);
        supplierItem(supplier("Dry Goods"), rice, "4.00", 3, "1", "0", true);

        assertThat(forecastService.suggestions()).isEmpty();
    }

    @Test
    void thinHistoryFallsBackToTheTargetLevel() {
        Item rice = item("RIC-01", "Rice", "kg", false, "30", "20", 7, "40");
        supplierItem(supplier("Dry Goods"), rice, "4.00", 3, "10", "0", true);
        usage(rice, "5");

        ReorderSuggestionResponse row = suggestionFor(rice);

        assertThat(row.enoughData()).isFalse();
        assertThat(row.suggestedQuantity()).isEqualByComparingTo("10.000");
    }

    // ---- Purchase orders (P1-P6) ----

    @Test
    void smallOrderApprovesItselfAndLargeOrderWaitsForTheOwner() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "0", 7, null);
        Supplier supplier = supplier("Dry Goods");
        supplierItem(supplier, rice, "10.00", 2, "1", "0", true);

        PurchaseOrderResponse small = purchaseOrderService.create(
                order(supplier, rice, "10"), manager.getId());
        assertThat(small.totalAmount()).isEqualByComparingTo("100.00");
        assertThat(purchaseOrderService.submit(small.id()).status())
                .isEqualTo(PurchaseOrderStatus.APPROVED);

        PurchaseOrderResponse large = purchaseOrderService.create(
                order(supplier, rice, "100"), manager.getId());
        assertThat(purchaseOrderService.submit(large.id()).status())
                .isEqualTo(PurchaseOrderStatus.PENDING_APPROVAL);

        assertThat(purchaseOrderService.approve(large.id(), owner.getId()).status())
                .isEqualTo(PurchaseOrderStatus.APPROVED);
    }

    @Test
    void illegalTransitionsAreRefused() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "0", 7, null);
        Supplier supplier = supplier("Dry Goods");
        supplierItem(supplier, rice, "10.00", 2, "1", "0", true);
        PurchaseOrderResponse draft = purchaseOrderService.create(
                order(supplier, rice, "10"), manager.getId());

        assertThatThrownBy(() -> purchaseOrderService.send(draft.id()))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("draft");

        Long approved = purchaseOrderService.submit(draft.id()).id();
        assertThatThrownBy(() -> purchaseOrderService.approve(approved, owner.getId()))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void receivingMovesStockAndCompletesTheOrder() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "0", 7, null);
        Supplier supplier = supplier("Dry Goods");
        supplierItem(supplier, rice, "10.00", 2, "1", "0", true);

        PurchaseOrderResponse order = purchaseOrderService.create(
                order(supplier, rice, "10"), manager.getId());
        assertThat(order.poNumber()).startsWith("PO-");
        purchaseOrderService.submit(order.id());
        purchaseOrderService.send(order.id());

        PurchaseOrderLineResponse line = order.items().get(0);
        ReceiveResponse partial = purchaseOrderService.receive(order.id(),
                new ReceiveRequest(List.of(new ReceiveLineRequest(line.id(), new BigDecimal("4"), null))),
                manager.getId());

        assertThat(partial.order().status()).isEqualTo(PurchaseOrderStatus.PARTIALLY_RECEIVED);
        assertThat(quantityOf(rice)).isEqualByComparingTo("4");

        StockMovement movement = stockMovementRepository.findByItemIdOrderByIdDesc(rice.getId()).get(0);
        assertThat(movement.getPoItemId()).isEqualTo(line.id());

        ReceiveResponse rest = purchaseOrderService.receive(order.id(),
                new ReceiveRequest(List.of(new ReceiveLineRequest(line.id(), new BigDecimal("6"), null))),
                manager.getId());

        assertThat(rest.order().status()).isEqualTo(PurchaseOrderStatus.RECEIVED);
        assertThat(quantityOf(rice)).isEqualByComparingTo("10");
        assertThat(rest.warnings()).isEmpty();
    }

    @Test
    void receivingMoreThanOrderedIsRecordedWithAWarning() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "0", 7, null);
        Supplier supplier = supplier("Dry Goods");
        supplierItem(supplier, rice, "10.00", 2, "1", "0", true);

        PurchaseOrderResponse order = purchaseOrderService.create(
                order(supplier, rice, "5"), manager.getId());
        purchaseOrderService.submit(order.id());
        purchaseOrderService.send(order.id());

        ReceiveResponse response = purchaseOrderService.receive(order.id(),
                new ReceiveRequest(List.of(new ReceiveLineRequest(
                        order.items().get(0).id(), new BigDecimal("7"), null))),
                manager.getId());

        assertThat(response.warnings()).hasSize(1);
        assertThat(quantityOf(rice)).isEqualByComparingTo("7");
    }

    @Test
    void deliveryCannotBeReceivedBeforeTheOrderIsSent() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "0", 7, null);
        Supplier supplier = supplier("Dry Goods");
        supplierItem(supplier, rice, "10.00", 2, "1", "0", true);
        PurchaseOrderResponse order = purchaseOrderService.create(
                order(supplier, rice, "5"), manager.getId());

        assertThatThrownBy(() -> purchaseOrderService.receive(order.id(),
                new ReceiveRequest(List.of(new ReceiveLineRequest(
                        order.items().get(0).id(), new BigDecimal("1"), null))),
                manager.getId()))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("cannot be received");
    }

    @Test
    void priceIsSnapshottedWhenTheOrderIsCreated() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "0", 7, null);
        Supplier supplier = supplier("Dry Goods");
        SupplierItem supplierItem = supplierItem(supplier, rice, "10.00", 2, "1", "0", true);

        PurchaseOrderResponse order = purchaseOrderService.create(
                order(supplier, rice, "5"), manager.getId());

        supplierItem.setUnitPrice(new BigDecimal("99.00"));
        supplierItemRepository.saveAndFlush(supplierItem);

        assertThat(purchaseOrderService.get(order.id()).items().get(0).unitPrice())
                .isEqualByComparingTo("10.00");
        assertThat(purchaseOrderService.get(order.id()).totalAmount())
                .isEqualByComparingTo("50.00");
    }

    @Test
    void suggestionsBecomeOneOrderPerSupplierAndSkipItemsWithoutOne() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "10", 7, "20");
        Item chicken = item("CHK-01", "Chicken", "kg", false, "0", "10", 7, "20");
        Item salt = item("SLT-01", "Salt", "kg", false, "0", "10", 7, "20");

        supplierItem(supplier("Dry Goods"), rice, "4.00", 2, "1", "0", true);
        supplierItem(supplier("Fresh Poultry"), chicken, "12.50", 2, "1", "0", true);
        // Salt has no supplier at all.

        FromSuggestionsResponse response = purchaseOrderService.createFromSuggestions(
                new FromSuggestionsRequest(List.of(rice.getId(), chicken.getId(), salt.getId())),
                manager.getId());

        assertThat(response.orders()).hasSize(2);
        assertThat(response.orders()).extracting(PurchaseOrderResponse::supplierName)
                .containsExactlyInAnyOrder("Dry Goods", "Fresh Poultry");
        assertThat(response.skippedItems()).singleElement()
                .asString().contains("Salt");
    }

    @Test
    void itemFromAnotherSupplierIsRejected() {
        Item rice = item("RIC-01", "Rice", "kg", false, "0", "0", 7, null);
        Supplier dryGoods = supplier("Dry Goods");
        Supplier other = supplier("Other");
        supplierItem(dryGoods, rice, "4.00", 2, "1", "0", true);

        assertThatThrownBy(() -> purchaseOrderService.create(
                new PurchaseOrderRequest(other.getId(), null, null,
                        List.of(new PurchaseOrderLineRequest(rice.getId(), new BigDecimal("5")))),
                manager.getId()))
                .isInstanceOf(com.smartstock.smartstock_api.common.BusinessException.class)
                .hasMessageContaining("not supplied by");
    }

    // ---- helpers ----

    private ReorderSuggestionResponse suggestionFor(Item item) {
        return forecastService.suggestions().stream()
                .filter(row -> row.itemId().equals(item.getId()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("No suggestion for " + item.getSku()));
    }

    private PurchaseOrderRequest order(Supplier supplier, Item item, String quantity) {
        return new PurchaseOrderRequest(supplier.getId(), LocalDate.now().plusDays(2), null,
                List.of(new PurchaseOrderLineRequest(item.getId(), new BigDecimal(quantity))));
    }

    /** Writes the given quantities to the last N days ending yesterday, KL time. */
    private void usage(Item item, String... quantities) {
        LocalDate today = LocalDate.now(KUALA_LUMPUR);
        for (int i = 0; i < quantities.length; i++) {
            DailyUsage row = new DailyUsage();
            row.setItemId(item.getId());
            row.setUsageDate(today.minusDays(quantities.length - i));
            row.setUsageQty(new BigDecimal(quantities[i]));
            row.setWeekday((short) row.getUsageDate().getDayOfWeek().getValue());
            dailyUsageRepository.save(row);
        }
        dailyUsageRepository.flush();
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

    private Item item(String sku, String nameEn, String unit, boolean perishable,
                      String quantity, String safetyStock, int reviewDays, String targetLevel) {
        Item item = new Item();
        item.setSku(sku);
        item.setNameEn(nameEn);
        item.setNameMs(nameEn);
        item.setUnit(unit);
        item.setPerishable(perishable);
        item.setQuantity(new BigDecimal(quantity));
        item.setSafetyStock(new BigDecimal(safetyStock));
        item.setReviewDays(reviewDays);
        item.setTargetLevel(targetLevel == null ? null : new BigDecimal(targetLevel));
        item.setActive(true);
        return itemRepository.saveAndFlush(item);
    }

    private Supplier supplier(String name) {
        Supplier supplier = new Supplier();
        supplier.setName(name);
        supplier.setActive(true);
        return supplierRepository.saveAndFlush(supplier);
    }

    private SupplierItem supplierItem(Supplier supplier, Item item, String price, int leadDays,
                                      String packSize, String minOrder, boolean preferred) {
        SupplierItem supplierItem = new SupplierItem();
        supplierItem.setSupplier(supplier);
        supplierItem.setItem(item);
        supplierItem.setUnitPrice(new BigDecimal(price));
        supplierItem.setLeadTimeDays(leadDays);
        supplierItem.setPackSize(new BigDecimal(packSize));
        supplierItem.setMinOrderQty(new BigDecimal(minOrder));
        supplierItem.setPreferred(preferred);
        return supplierItemRepository.saveAndFlush(supplierItem);
    }
}
