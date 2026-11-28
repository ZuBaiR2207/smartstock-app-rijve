package com.smartstock.smartstock_api.settings;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "settings")
@Getter
@Setter
@NoArgsConstructor
public class Settings {

    // The table holds exactly one row (id = 1), seeded by V1. SMALLINT in the schema.
    @Id
    private Short id = 1;

    @Column(name = "approval_threshold", nullable = false, precision = 12, scale = 2)
    private BigDecimal approvalThreshold = new BigDecimal("500.00");

    @Column(name = "forecast_days", nullable = false)
    private int forecastDays = 7;

    @Column(name = "default_safety_days", nullable = false)
    private int defaultSafetyDays = 2;
}
