package com.smartstock.smartstock_api.forecast;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface DailyUsageRepository extends JpaRepository<DailyUsage, Long> {
    List<DailyUsage> findByUsageDateBetween(LocalDate from, LocalDate to);
    Optional<DailyUsage> findByItemIdAndUsageDate(Long itemId, LocalDate usageDate);
    List<DailyUsage> findByItemIdOrderByUsageDateAsc(Long itemId);
}
