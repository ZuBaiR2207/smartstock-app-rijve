package com.smartstock.smartstock_api.config;

import com.smartstock.smartstock_api.user.Role;
import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class OwnerBootstrap implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(OwnerBootstrap.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${BOOTSTRAP_OWNER_EMAIL:}")
    private String ownerEmail;

    @Value("${BOOTSTRAP_OWNER_PASSWORD:}")
    private String ownerPassword;

    public OwnerBootstrap(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        if (userRepository.count() > 0) {
            return;
        }

        if (ownerEmail.isBlank() || ownerPassword.isBlank()) {
            log.warn("Users table is empty but BOOTSTRAP_OWNER_EMAIL / BOOTSTRAP_OWNER_PASSWORD " +
                     "are not set. No owner account was created. Set these env vars and restart.");
            return;
        }

        User owner = new User();
        owner.setName("Owner");
        owner.setEmail(ownerEmail);
        owner.setPasswordHash(passwordEncoder.encode(ownerPassword));
        owner.setRole(Role.OWNER);
        owner.setActive(true);
        userRepository.save(owner);
        log.info("Bootstrap: created initial OWNER account for {}", ownerEmail);
    }
}
