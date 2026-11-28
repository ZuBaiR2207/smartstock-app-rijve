package com.smartstock.smartstock_api.purchase;

import java.util.Map;
import java.util.Set;

public enum PurchaseOrderStatus {
    DRAFT,
    PENDING_APPROVAL,
    APPROVED,
    SENT,
    PARTIALLY_RECEIVED,
    RECEIVED,
    CANCELLED;

    // R17: only these moves are legal; everything else is a 409.
    private static final Map<PurchaseOrderStatus, Set<PurchaseOrderStatus>> ALLOWED = Map.of(
            DRAFT, Set.of(PENDING_APPROVAL, APPROVED, CANCELLED),
            PENDING_APPROVAL, Set.of(APPROVED, CANCELLED),
            APPROVED, Set.of(SENT, CANCELLED),
            SENT, Set.of(PARTIALLY_RECEIVED, RECEIVED, CANCELLED),
            PARTIALLY_RECEIVED, Set.of(PARTIALLY_RECEIVED, RECEIVED, CANCELLED),
            RECEIVED, Set.of(),
            CANCELLED, Set.of());

    public boolean canTransitionTo(PurchaseOrderStatus next) {
        return ALLOWED.getOrDefault(this, Set.of()).contains(next);
    }
}
