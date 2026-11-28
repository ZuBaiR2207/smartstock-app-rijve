package com.smartstock.smartstock_api.supplier;

import com.smartstock.smartstock_api.item.Item;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "supplier_items")
@Getter
@Setter
@NoArgsConstructor
public class SupplierItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supplier_id", nullable = false)
    private Supplier supplier;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "item_id", nullable = false)
    private Item item;

    @Column(name = "unit_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitPrice;

    @Column(name = "lead_time_days", nullable = false)
    private int leadTimeDays = 1;

    @Column(name = "pack_size", nullable = false, precision = 12, scale = 3)
    private BigDecimal packSize = BigDecimal.ONE;

    @Column(name = "min_order_qty", nullable = false, precision = 12, scale = 3)
    private BigDecimal minOrderQty = BigDecimal.ZERO;

    @Column(nullable = false)
    private boolean preferred;
}
