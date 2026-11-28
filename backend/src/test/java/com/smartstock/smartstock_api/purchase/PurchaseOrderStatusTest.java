package com.smartstock.smartstock_api.purchase;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** P1: every allowed transition succeeds and every other one is refused. */
class PurchaseOrderStatusTest {

    private static final Set<String> ALLOWED = Set.of(
            "DRAFT>PENDING_APPROVAL",
            "DRAFT>APPROVED",
            "DRAFT>CANCELLED",
            "PENDING_APPROVAL>APPROVED",
            "PENDING_APPROVAL>CANCELLED",
            "APPROVED>SENT",
            "APPROVED>CANCELLED",
            "SENT>PARTIALLY_RECEIVED",
            "SENT>RECEIVED",
            "SENT>CANCELLED",
            "PARTIALLY_RECEIVED>PARTIALLY_RECEIVED",
            "PARTIALLY_RECEIVED>RECEIVED",
            "PARTIALLY_RECEIVED>CANCELLED");

    @Test
    void onlyDocumentedTransitionsAreAllowed() {
        for (PurchaseOrderStatus from : PurchaseOrderStatus.values()) {
            for (PurchaseOrderStatus to : PurchaseOrderStatus.values()) {
                String key = from + ">" + to;
                assertThat(from.canTransitionTo(to))
                        .as("transition %s", key)
                        .isEqualTo(ALLOWED.contains(key));
            }
        }
    }

    @Test
    void terminalStatusesGoNowhere() {
        for (PurchaseOrderStatus to : PurchaseOrderStatus.values()) {
            assertThat(PurchaseOrderStatus.RECEIVED.canTransitionTo(to)).isFalse();
            assertThat(PurchaseOrderStatus.CANCELLED.canTransitionTo(to)).isFalse();
        }
    }
}
