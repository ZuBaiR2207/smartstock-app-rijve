package com.smartstock.smartstock_api.item;

import com.smartstock.smartstock_api.TestcontainersConfiguration;
import com.smartstock.smartstock_api.auth.AuthService;
import com.smartstock.smartstock_api.user.Role;
import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional
class ItemIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired CategoryRepository categoryRepository;
    @Autowired ItemRepository itemRepository;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired AuthService authService;

    private String ownerToken;
    private String managerToken;
    private String staffToken;

    @BeforeEach
    void setUp() {
        userRepository.deleteAll();
        managerToken = tokenFor("Manager", "manager@example.com", Role.MANAGER);
        staffToken = tokenFor("Staff", "staff@example.com", Role.STAFF);
        ownerToken = tokenFor("Owner", "owner@example.com", Role.OWNER);
    }

    @Test
    void managerCreatesItemWithZeroQuantityAndNormalisedSku() throws Exception {
        mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(itemBody("chk-01", "Chicken", "Ayam")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sku").value("CHK-01"))
                .andExpect(jsonPath("$.nameEn").value("Chicken"))
                .andExpect(jsonPath("$.nameMs").value("Ayam"))
                .andExpect(jsonPath("$.quantity").value(0))
                .andExpect(jsonPath("$.active").value(true));
    }

    @Test
    void duplicateSkuReturns409() throws Exception {
        createItem("KUM-01", "Ikan bilis", "Ikan bilis");

        mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(itemBody("kum-01", "Anchovies", "Ikan bilis")))
                .andExpect(status().isConflict());
    }

    @Test
    void staffCannotCreateItem() throws Exception {
        mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + staffToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(itemBody("STF-01", "Santan", "Santan")))
                .andExpect(status().isForbidden());
    }

    @Test
    void searchMatchesSkuEnglishAndMalayNamesCaseInsensitively() throws Exception {
        createItem("CHK-01", "Chicken", "Ayam");
        createItem("RIC-01", "Rice", "Beras");
        createItem("CLD-01", "Dried chilli", "Cili kering");

        mockMvc.perform(get("/api/items").param("q", "AYAM")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].sku").value("CHK-01"));

        mockMvc.perform(get("/api/items").param("q", "chk")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].sku").value("CHK-01"));

        mockMvc.perform(get("/api/items").param("q", "chicken")
                        .header("Authorization", "Bearer " + staffToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void softDeleteHidesItemFromListButKeepsTheRecord() throws Exception {
        Long id = createItem("SAN-01", "Coconut milk", "Santan");

        mockMvc.perform(delete("/api/items/" + id)
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/items").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        mockMvc.perform(get("/api/items/" + id).header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void updateDoesNotTouchQuantity() throws Exception {
        Long id = createItem("EGG-01", "Eggs", "Telur");

        mockMvc.perform(put("/api/items/" + id)
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sku":"EGG-01","nameEn":"Eggs","nameMs":"Telur","unit":"pcs",
                                 "perishable":true,"safetyStock":30,"targetLevel":120,"reviewDays":3}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.safetyStock").value(30))
                .andExpect(jsonPath("$.quantity").value(0));

        assertThat(itemRepository.findById(id).orElseThrow().getQuantity())
                .isEqualByComparingTo(new BigDecimal("0"));
    }

    @Test
    void negativeSafetyStockReturns400() throws Exception {
        mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sku":"BAD-01","nameEn":"Bad","unit":"kg","perishable":false,
                                 "safetyStock":-1}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.safetyStock").exists());
    }

    @Test
    void unknownCategoryReturns404() throws Exception {
        mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sku":"CAT-01","nameEn":"Mystery","unit":"kg","perishable":false,
                                 "categoryId":999999}
                                """))
                .andExpect(status().isNotFound());
    }

    @Test
    void categoryIsReturnedOnTheItem() throws Exception {
        Category category = new Category();
        category.setName("Protein");
        category = categoryRepository.save(category);

        mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sku":"PRO-01","nameEn":"Chicken","nameMs":"Ayam","unit":"kg",
                                 "categoryId":%d,"perishable":true}
                                """.formatted(category.getId())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.categoryId").value(category.getId()))
                .andExpect(jsonPath("$.categoryName").value("Protein"));
    }

    private String itemBody(String sku, String nameEn, String nameMs) {
        return """
                {"sku":"%s","nameEn":"%s","nameMs":"%s","unit":"kg","perishable":true}
                """.formatted(sku, nameEn, nameMs);
    }

    private Long createItem(String sku, String nameEn, String nameMs) throws Exception {
        String response = mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(itemBody(sku, nameEn, nameMs)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return itemRepository.findAll().stream()
                .filter(i -> i.getSku().equals(sku.trim().toUpperCase()))
                .map(Item::getId)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Item was not persisted: " + response));
    }

    private String tokenFor(String name, String email, Role role) {
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode("Password123!"));
        user.setRole(role);
        user.setActive(true);
        userRepository.save(user);
        return authService.login(email, "Password123!").token();
    }
}
