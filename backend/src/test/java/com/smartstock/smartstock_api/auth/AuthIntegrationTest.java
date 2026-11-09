package com.smartstock.smartstock_api.auth;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.user.Role;
import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional
class AuthIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired AuthService authService;

    private User owner;
    private User staffUser;
    private User inactiveUser;

    @BeforeEach
    void setUp() {
        userRepository.deleteAll();

        owner = new User();
        owner.setName("Owner");
        owner.setEmail("owner@example.com");
        owner.setPasswordHash(passwordEncoder.encode("OwnerPassword123!"));
        owner.setRole(Role.OWNER);
        owner.setActive(true);
        owner = userRepository.save(owner);

        staffUser = new User();
        staffUser.setName("Staff");
        staffUser.setEmail("staff@example.com");
        staffUser.setPasswordHash(passwordEncoder.encode("StaffPassword123!"));
        staffUser.setRole(Role.STAFF);
        staffUser.setActive(true);
        staffUser = userRepository.save(staffUser);

        inactiveUser = new User();
        inactiveUser.setName("Inactive");
        inactiveUser.setEmail("inactive@example.com");
        inactiveUser.setPasswordHash(passwordEncoder.encode("InactivePassword123!"));
        inactiveUser.setRole(Role.STAFF);
        inactiveUser.setActive(false);
        inactiveUser = userRepository.save(inactiveUser);
    }

    // ── Login ────────────────────────────────────────────────────────────────

    @Test
    void loginSuccess() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"owner@example.com","password":"OwnerPassword123!"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.expiresIn").value(3600));
    }

    @Test
    void loginWrongPassword() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"owner@example.com","password":"WrongPassword!"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));
    }

    @Test
    void loginUnknownEmail() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"nobody@example.com","password":"SomePassword123!"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));
    }

    @Test
    void loginInactiveUser() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"inactive@example.com","password":"InactivePassword123!"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));
    }

    // ── /me ──────────────────────────────────────────────────────────────────

    @Test
    void meWithValidToken() throws Exception {
        String token = authService.login("owner@example.com", "OwnerPassword123!").token();
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("owner@example.com"))
                .andExpect(jsonPath("$.role").value("OWNER"));
    }

    @Test
    void meWithNoToken() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());
    }

    // ── Deactivated user with existing token ─────────────────────────────────

    @Test
    void deactivatedUserWithExistingTokenGets401() throws Exception {
        // Obtain token while still active
        String token = authService.login("staff@example.com", "StaffPassword123!").token();

        // Deactivate the user
        staffUser.setActive(false);
        userRepository.saveAndFlush(staffUser);

        // Token is structurally valid but user is now inactive
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
    }

    // ── /api/users access control ─────────────────────────────────────────────

    @Test
    void staffCannotAccessUsers() throws Exception {
        String token = authService.login("staff@example.com", "StaffPassword123!").token();
        mockMvc.perform(get("/api/users")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void noTokenGets401OnUsers() throws Exception {
        mockMvc.perform(get("/api/users"))
                .andExpect(status().isUnauthorized());
    }

    // ── OWNER creates user ────────────────────────────────────────────────────

    @Test
    void ownerCreatesUser() throws Exception {
        String token = authService.login("owner@example.com", "OwnerPassword123!").token();
        mockMvc.perform(post("/api/users")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"New Manager","email":"mgr@example.com",
                                 "password":"ManagerPassword123!","role":"MANAGER"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("mgr@example.com"))
                .andExpect(jsonPath("$.role").value("MANAGER"));
    }

    // ── Duplicate email ───────────────────────────────────────────────────────

    @Test
    void duplicateEmailReturns409() throws Exception {
        String token = authService.login("owner@example.com", "OwnerPassword123!").token();
        mockMvc.perform(post("/api/users")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Dup","email":"staff@example.com",
                                 "password":"AnotherPassword123!","role":"STAFF"}
                                """))
                .andExpect(status().isConflict());
    }

    // ── Weak password ─────────────────────────────────────────────────────────

    @Test
    void weakPasswordReturns400() throws Exception {
        String token = authService.login("owner@example.com", "OwnerPassword123!").token();
        mockMvc.perform(post("/api/users")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Weak","email":"weak@example.com",
                                 "password":"short","role":"STAFF"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.password").exists());
    }

    // ── Last OWNER protection ─────────────────────────────────────────────────

    @Test
    void cannotDeactivateLastOwner() throws Exception {
        String token = authService.login("owner@example.com", "OwnerPassword123!").token();
        mockMvc.perform(patch("/api/users/" + owner.getId())
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active":false}
                                """))
                .andExpect(status().isConflict());
    }

    @Test
    void cannotDemoteLastOwner() throws Exception {
        String token = authService.login("owner@example.com", "OwnerPassword123!").token();
        mockMvc.perform(patch("/api/users/" + owner.getId())
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"role":"MANAGER"}
                                """))
                .andExpect(status().isConflict());
    }
}
