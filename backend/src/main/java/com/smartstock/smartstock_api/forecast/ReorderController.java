package com.smartstock.smartstock_api.forecast;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/reorder")
public class ReorderController {

    private final ForecastService forecastService;

    public ReorderController(ForecastService forecastService) {
        this.forecastService = forecastService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public List<ReorderSuggestionResponse> suggestions() {
        return forecastService.suggestions();
    }

    // The item ledger shows a real reorder point for every item, not just the ones to order.
    @GetMapping("/overview")
    public List<ReorderOverviewResponse> overview() {
        return forecastService.overview();
    }
}
