package com.smartstock.smartstock_api.auth;

import com.smartstock.smartstock_api.user.User;
import com.smartstock.smartstock_api.user.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Service
public class AuthService {

    // Dummy hash used to prevent timing attacks on unknown-email requests.
    // This is a BCrypt hash of a random string and is NOT a real password.
    private static final String DUMMY_HASH =
            "$2a$10$7EqJtq98hPqEX7fNZaFWoO4s3IURcVDxpUHIHIeNqOGLPqNqIJuJa";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtEncoder jwtEncoder;

    @Value("${app.jwt.expiry-minutes:60}")
    private long expiryMinutes;

    @Value("${app.jwt.issuer:smartstock-api}")
    private String issuer;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtEncoder jwtEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtEncoder = jwtEncoder;
    }

    public AuthResponse login(String email, String password) {
        var user = userRepository.findByEmail(email).orElse(null);

        // Always run BCrypt to prevent timing-based email enumeration.
        String hashToCheck = (user != null) ? user.getPasswordHash() : DUMMY_HASH;
        boolean passwordMatches = passwordEncoder.matches(password, hashToCheck);

        if (user == null || !passwordMatches || !user.isActive()) {
            // Generic message — never reveal whether the email exists or account is inactive.
            throw new BadCredentialsException("Invalid email or password");
        }

        return new AuthResponse(generateToken(user), expiryMinutes * 60);
    }

    private String generateToken(User user) {
        Instant now = Instant.now();
        Instant expiry = now.plus(expiryMinutes, ChronoUnit.MINUTES);

        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .issuedAt(now)
                .expiresAt(expiry)
                .subject(String.valueOf(user.getId()))
                .claim("role", user.getRole().name())
                .claim("name", user.getName())
                .build();

        return jwtEncoder.encode(
                JwtEncoderParameters.from(
                        JwsHeader.with(MacAlgorithm.HS256).build(),
                        claims)
        ).getTokenValue();
    }
}
