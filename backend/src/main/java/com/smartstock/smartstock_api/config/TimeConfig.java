package com.smartstock.smartstock_api.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
public class TimeConfig {

    // Injected so date-based logic can be tested with a fixed clock.
    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }
}
