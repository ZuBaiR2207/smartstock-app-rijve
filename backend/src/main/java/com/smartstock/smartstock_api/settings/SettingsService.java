package com.smartstock.smartstock_api.settings;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class SettingsService {

    private static final Short SETTINGS_ROW = 1;

    private final SettingsRepository settingsRepository;

    public SettingsService(SettingsRepository settingsRepository) {
        this.settingsRepository = settingsRepository;
    }

    @Transactional(readOnly = true)
    public Settings current() {
        return settingsRepository.findById(SETTINGS_ROW).orElseGet(Settings::new);
    }

    @Transactional(readOnly = true)
    public SettingsResponse get() {
        return SettingsResponse.from(current());
    }

    public SettingsResponse update(UpdateSettingsRequest req) {
        Settings settings = settingsRepository.findById(SETTINGS_ROW).orElseGet(() -> {
            Settings fresh = new Settings();
            return settingsRepository.save(fresh);
        });
        settings.setApprovalThreshold(req.approvalThreshold());
        settings.setForecastDays(req.forecastDays());
        settings.setDefaultSafetyDays(req.defaultSafetyDays());
        return SettingsResponse.from(settings);
    }
}
