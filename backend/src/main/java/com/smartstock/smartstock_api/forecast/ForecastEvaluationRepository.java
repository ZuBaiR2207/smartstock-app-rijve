package com.smartstock.smartstock_api.forecast;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ForecastEvaluationRepository extends JpaRepository<ForecastEvaluation, Long> {
    List<ForecastEvaluation> findTop200ByOrderByIdDesc();
    void deleteByItemId(Long itemId);
}
