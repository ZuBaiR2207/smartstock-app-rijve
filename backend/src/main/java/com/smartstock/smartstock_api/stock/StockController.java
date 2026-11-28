package com.smartstock.smartstock_api.stock;

import com.smartstock.smartstock_api.user.User;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class StockController {

    private static final int MAX_LIMIT = 200;

    private final StockService stockService;

    public StockController(StockService stockService) {
        this.stockService = stockService;
    }

    // Staff record usage, waste and deliveries; the movement itself carries who did it.
    @PostMapping("/stock-movements")
    @PreAuthorize("isAuthenticated()")
    @ResponseStatus(HttpStatus.CREATED)
    public StockMovementResponse record(@Valid @RequestBody CreateStockMovementRequest request,
                                        @AuthenticationPrincipal User user) {
        return stockService.record(request, user.getId());
    }

    @GetMapping("/stock-movements")
    public List<StockMovementResponse> history(@RequestParam(required = false) Long itemId,
                                               @RequestParam(required = false) StockMovementType type,
                                               @RequestParam(defaultValue = "false") boolean mine,
                                               @RequestParam(defaultValue = "50") int limit,
                                               @AuthenticationPrincipal User user) {
        Long userId = mine ? user.getId() : null;
        return stockService.history(itemId, type, userId, Math.min(Math.max(limit, 1), MAX_LIMIT));
    }

    // R5/R11: only a manager or owner counts stock, and the count always needs a reason.
    @PostMapping("/stock-counts")
    @PreAuthorize("hasAnyRole('OWNER','MANAGER')")
    @ResponseStatus(HttpStatus.CREATED)
    public StockMovementResponse count(@Valid @RequestBody StockCountRequest request,
                                       @AuthenticationPrincipal User user) {
        return stockService.recordCount(request, user.getId());
    }
}
