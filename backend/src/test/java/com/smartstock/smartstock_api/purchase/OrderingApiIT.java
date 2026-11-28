package com.smartstock.smartstock_api.purchase;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.auth.AuthService;
import com.smartstock.smartstock_api.user.Role;
import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
class OrderingApiIT {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired AuthService authService;
    @Autowired JdbcTemplate jdbcTemplate;

    private String ownerToken;
    private String managerToken;
    private String staffToken;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("""
                TRUNCATE stock_movements, po_items, purchase_orders, daily_usage,
                         supplier_items, suppliers, items, categories
                RESTART IDENTITY CASCADE
                """);
        userRepository.deleteAll();

        ownerToken = user("Owner", "owner@example.com", Role.OWNER);
        managerToken = user("Manager", "manager@example.com", Role.MANAGER);
        staffToken = user("Staff", "staff@example.com", Role.STAFF);
    }

    @Test
    void staffCannotSeeReorderSuggestions() throws Exception {
        mockMvc.perform(get("/api/reorder").header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/reorder").header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk());
    }

    @Test
    void suppliersAreManagedByManagersOnly() throws Exception {
        String body = """
                {"name":"Fresh Poultry","phone":"0312345678"}
                """;

        mockMvc.perform(post("/api/suppliers")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/suppliers")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Fresh Poultry"))
                .andExpect(jsonPath("$.active").value(true));

        mockMvc.perform(get("/api/suppliers").header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Fresh Poultry"));
    }

    @Test
    void onlyTheOwnerChangesSettings() throws Exception {
        String body = """
                {"approvalThreshold":750.00,"forecastDays":7,"defaultSafetyDays":2}
                """;

        mockMvc.perform(put("/api/settings")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/settings")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approvalThreshold").value(750.00));
    }

    @Test
    void staffCannotCreateOrSubmitOrdersButCanReadThem() throws Exception {
        mockMvc.perform(post("/api/purchase-orders")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"supplierId\":1,\"lines\":[{\"itemId\":1,\"quantity\":1}]}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/purchase-orders/1/submit")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/purchase-orders").header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk());
    }

    @Test
    void settingsAreReadableByAnySignedInUser() throws Exception {
        mockMvc.perform(get("/api/settings").header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.forecastDays").exists());
    }

    @Test
    void unauthenticatedRequestsGet401() throws Exception {
        mockMvc.perform(get("/api/purchase-orders")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/reports/summary")).andExpect(status().isUnauthorized());
    }

    private String user(String name, String email, Role role) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode("Password123!"));
        user.setRole(role);
        user.setActive(true);
        userRepository.saveAndFlush(user);
        return authService.login(email, "Password123!").token();
    }
}
