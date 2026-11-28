package com.smartstock.smartstock_api.forecast;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class DailyUsageJob {

    private final DailyUsageService dailyUsageService;

    public DailyUsageJob(DailyUsageService dailyUsageService) {
        this.dailyUsageService = dailyUsageService;
    }

    // Just after midnight in Kuala Lumpur, so the whole service day is complete.
    @Scheduled(cron = "0 10 0 * * *", zone = "Asia/Kuala_Lumpur")
    public void run() {
        dailyUsageService.aggregateYesterday();
    }
}
