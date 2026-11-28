package com.smartstock.smartstock_api.purchase;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class AutoReorderJob {

    private static final Logger log = LoggerFactory.getLogger(AutoReorderJob.class);

    private final AutoReorderService autoReorderService;
    private final boolean enabled;

    public AutoReorderJob(AutoReorderService autoReorderService,
                          @Value("${app.reorder.auto-draft-enabled:true}") boolean enabled) {
        this.autoReorderService = autoReorderService;
        this.enabled = enabled;
    }

    // Runs after the 00:10 usage roll-up, so the forecasts use yesterday's numbers.
    @Scheduled(cron = "${app.reorder.auto-draft-cron:0 30 0 * * *}",
            zone = "${app.timezone:Asia/Kuala_Lumpur}")
    public void run() {
        if (!enabled) {
            log.debug("Automatic ordering is switched off");
            return;
        }
        try {
            AutoReorderResponse result = autoReorderService.draftMissingOrders();
            log.info("Automatic ordering drafted {} purchase order(s) and skipped {} item(s)",
                    result.drafted().size(), result.skipped().size());
            result.drafted().forEach(order -> log.info("Drafted {} for {}",
                    order.poNumber(), order.supplierName()));
        } catch (RuntimeException e) {
            // A failed night must not stop the app; the next run tries again.
            log.warn("Automatic ordering did not run: {}", e.getMessage());
        }
    }
}
