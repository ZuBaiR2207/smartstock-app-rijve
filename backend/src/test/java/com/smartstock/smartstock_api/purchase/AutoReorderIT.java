package com.smartstock.smartstock_api.purchase;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.common.BusinessException;
import com.smartstock.smartstock_api.forecast.DailyUsage;
import com.smartstock.smartstock_api.forecast.DailyUsageRepository;
import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.item.ItemRepository;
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
class AutoReorderIT {

    private static final ZoneId KUALA_LUMPUR = ZoneId.of("Asia/Kuala_Lumpur");

    @Autowired UserRepository userRepository;
    @Autowired ItemRepository itemRepository;
    @Autowired SupplierRepository supplierRepository;
    @Autowired SupplierItemRepository supplierItemRepository;
    @Autowired DailyUsageRepository dailyUsageRepository;
    @Autowired PurchaseOrderRepository purchaseOrderRepository;
    @Autowired PurchaseOrderService purchaseOrderService;
    @Autowired AutoReorderService autoReorderService;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired JdbcTemplate jdbcTemplate;

    private User owner;
    private Supplier poultry;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("""
                TRUNCATE stock_movements, po_items, purchase_orders, daily_usage,
                         supplier_items, suppliers, items, categories
                RESTART IDENTITY CASCADE
                """);
        userRepository.deleteAll();

        owner = user("Owner", "owner@example.com", Role.OWNER);
        poultry = supplier("Fresh Poultry");
    }

    @Test
    void draftsOneOrderPerSupplierForItemsBelowTheReorderPoint() {
        Item chicken = item("CHK-01", "Chicken", "30", "10", 3);
        Item eggs = item("EGG-01", "Eggs", "10", "5", 3);
        supplierItem(poultry, chicken, "12.50", 2, "5", "0");
        supplierItem(poultry, eggs, "0.60", 2, "30", "0");
        usage(chicken, "12", "10", "11", "9", "14", "20", "18");
        usage(eggs, "5", "4", "6", "5", "5", "6", "4");

        AutoReorderResponse result = autoReorderService.draftMissingOrders();

        assertThat(result.drafted()).singleElement().satisfies(order -> {
            assertThat(order.status()).isEqualTo(PurchaseOrderStatus.DRAFT);
            assertThat(order.supplierName()).isEqualTo("Fresh Poultry");
            assertThat(order.notes()).contains("Drafted automatically");
            assertThat(order.createdByName()).isEqualTo("Owner");
            assertThat(order.expectedDate())
                    .isEqualTo(LocalDate.now(KUALA_LUMPUR).plusDays(2));
            assertThat(order.items()).hasSize(2);
            assertThat(order.totalAmount()).isPositive();
        });
        assertThat(result.skipped()).isEmpty();
        assertThat(purchaseOrderRepository.count()).isEqualTo(1);
    }

    @Test
    void aSecondRunDoesNotDraftTheSameItemAgain() {
        Item chicken = item("CHK-01", "Chicken", "30", "10", 3);
        supplierItem(poultry, chicken, "12.50", 2, "5", "0");
        usage(chicken, "12", "10", "11", "9", "14", "20", "18");

        assertThat(autoReorderService.draftMissingOrders().drafted()).hasSize(1);

        AutoReorderResponse again = autoReorderService.draftMissingOrders();

        assertThat(again.drafted()).isEmpty();
        assertThat(again.skipped()).singleElement().asString().contains("already on an open order");
        assertThat(purchaseOrderRepository.count()).isEqualTo(1);
    }

    @Test
    void itemsOnASentOrderAreLeftAlone() {
        Item chicken = item("CHK-01", "Chicken", "30", "10", 3);
        supplierItem(poultry, chicken, "12.50", 2, "5", "0");
        usage(chicken, "12", "10", "11", "9", "14", "20", "18");

        PurchaseOrderResponse manual = purchaseOrderService.create(
                new PurchaseOrderRequest(poultry.getId(), null, null,
                        List.of(new PurchaseOrderLineRequest(chicken.getId(), new BigDecimal("10")))),
                owner.getId());
        PurchaseOrderResponse submitted = purchaseOrderService.submit(manual.id());
        if (submitted.status() == PurchaseOrderStatus.PENDING_APPROVAL) {
            purchaseOrderService.approve(manual.id(), owner.getId());
        }
        purchaseOrderService.send(manual.id());

        assertThat(autoReorderService.draftMissingOrders().drafted()).isEmpty();
        assertThat(purchaseOrderRepository.count()).isEqualTo(1);
    }

    @Test
    void anItemWithNoSupplierIsReportedInsteadOfFailing() {
        Item rice = item("RIC-01", "Rice", "10", "20", 7);
        supplierItem(poultry, item("CHK-01", "Chicken", "30", "10", 3), "12.50", 2, "5", "0");
        usage(itemRepository.findBySku("CHK-01").orElseThrow(),
                "12", "10", "11", "9", "14", "20", "18");
        usage(rice, "5", "5", "5", "5", "5", "5", "5");

        AutoReorderResponse result = autoReorderService.draftMissingOrders();

        assertThat(result.drafted()).hasSize(1);
        assertThat(result.skipped()).singleElement().asString().contains("no supplier");
    }

    @Test
    void aFreshInstallWithNoUsageDraftsNothing() {
        item("CHK-01", "Chicken", "30", "10", 3);
        assertThat(autoReorderService.draftMissingOrders().drafted()).isEmpty();
        assertThat(purchaseOrderRepository.count()).isZero();
    }

    @Test
    void withoutAnActiveOwnerNothingIsDrafted() {
        owner.setActive(false);
        userRepository.saveAndFlush(owner);
        Item chicken = item("CHK-01", "Chicken", "30", "10", 3);
        supplierItem(poultry, chicken, "12.50", 2, "5", "0");
        usage(chicken, "12", "10", "11", "9", "14", "20", "18");

        assertThatThrownBy(() -> autoReorderService.draftMissingOrders())
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("owner");
    }

    // ---- helpers ----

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

    private User user(String name, String email, Role role) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode("Password123!"));
        user.setRole(role);
        user.setActive(true);
        return userRepository.save(user);
    }

    private Item item(String sku, String nameEn, String quantity, String safetyStock, int reviewDays) {
        Item item = new Item();
        item.setSku(sku);
        item.setNameEn(nameEn);
        item.setNameMs(nameEn);
        item.setUnit("kg");
        item.setPerishable(false);
        item.setQuantity(new BigDecimal(quantity));
        item.setSafetyStock(new BigDecimal(safetyStock));
        item.setReviewDays(reviewDays);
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
                                      String packSize, String minOrder) {
        SupplierItem supplierItem = new SupplierItem();
        supplierItem.setSupplier(supplier);
        supplierItem.setItem(item);
        supplierItem.setUnitPrice(new BigDecimal(price));
        supplierItem.setLeadTimeDays(leadDays);
        supplierItem.setPackSize(new BigDecimal(packSize));
        supplierItem.setMinOrderQty(new BigDecimal(minOrder));
        supplierItem.setPreferred(true);
        return supplierItemRepository.saveAndFlush(supplierItem);
    }
}
