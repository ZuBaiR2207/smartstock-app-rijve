package com.smartstock.smartstock_api.stock;

import com.smartstock.smartstock_api.item.Item;
import com.smartstock.smartstock_api.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

// R3: movements are permanent. The database trigger blocks UPDATE and DELETE,
// and @Immutable keeps Hibernate from ever issuing one.
@Entity
@Table(name = "stock_movements")
@Immutable
@Getter
@NoArgsConstructor
public class StockMovement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private StockMovementType type;

    // Signed: positive for IN, negative for USAGE, WASTE and corrective ADJUST.
    @Column(nullable = false, precision = 12, scale = 3)
    private BigDecimal quantity;

    @Column(name = "quantity_after", nullable = false, precision = 12, scale = 3)
    private BigDecimal quantityAfter;

    @Column(name = "reason_code", length = 30)
    private String reasonCode;

    @Column(length = 255)
    private String note;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    // Set when the movement came from receiving a purchase order line (R18).
    @Column(name = "po_item_id")
    private Long poItemId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    public StockMovement(Item item, StockMovementType type, BigDecimal quantity,
                         BigDecimal quantityAfter, String reasonCode, String note,
                         LocalDate expiryDate, User user) {
        this(item, type, quantity, quantityAfter, reasonCode, note, expiryDate, user, null);
    }

    public StockMovement(Item item, StockMovementType type, BigDecimal quantity,
                         BigDecimal quantityAfter, String reasonCode, String note,
                         LocalDate expiryDate, User user, Long poItemId) {
        this.item = item;
        this.type = type;
        this.quantity = quantity;
        this.quantityAfter = quantityAfter;
        this.reasonCode = reasonCode;
        this.note = note;
        this.expiryDate = expiryDate;
        this.user = user;
        this.poItemId = poItemId;
    }

    @PrePersist
    void prePersist() {
        if (createdAt == null) createdAt = OffsetDateTime.now();
    }
}
