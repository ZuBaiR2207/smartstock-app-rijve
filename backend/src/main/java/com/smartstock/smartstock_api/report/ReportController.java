package com.smartstock.smartstock_api.report;

import com.smartstock.smartstock_api.forecast.ForecastEvaluationResponse;
import com.smartstock.smartstock_api.forecast.ForecastEvaluationService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;
    private final ForecastEvaluationService evaluationService;

    public ReportController(ReportService reportService,
                            ForecastEvaluationService evaluationService) {
        this.reportService = reportService;
        this.evaluationService = evaluationService;
    }

    // The whole team sees the day's numbers; nothing here is restricted.
    @GetMapping("/summary")
    public ReportSummaryResponse summary() {
        return reportService.summary();
    }

    @GetMapping("/waste")
    public WasteReportResponse waste(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Kuala_Lumpur"));
        LocalDate end = to != null ? to : today;
        LocalDate start = from != null ? from : end.withDayOfMonth(1);
        return reportService.waste(start, end);
    }

    @GetMapping("/expiring")
    public List<ExpiringItemResponse> expiring() {
        return reportService.expiring();
    }

    @GetMapping("/forecast-evaluation")
    public List<ForecastEvaluationResponse> latestEvaluation() {
        return evaluationService.latest();
    }

    @PostMapping("/forecast-evaluation")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    public List<ForecastEvaluationResponse> evaluate() {
        return evaluationService.evaluate();
    }
}
