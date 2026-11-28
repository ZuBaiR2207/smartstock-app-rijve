package com.smartstock.smartstock_api.auth;

import com.smartstock.smartstock_api.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class JwtAuthenticationConverter
        implements Converter<Jwt, UsernamePasswordAuthenticationToken> {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthenticationConverter.class);

    private final UserRepository userRepository;

    public JwtAuthenticationConverter(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UsernamePasswordAuthenticationToken convert(Jwt jwt) {
        long userId;
        try {
            userId = Long.parseLong(jwt.getSubject());
        } catch (NumberFormatException e) {
            log.debug("JWT sub is not a valid user id");
            throw invalidToken();
        }

        var user = userRepository.findById(userId).orElse(null);
        if (user == null || !user.isActive()) {
            log.debug("JWT references unknown or inactive user id={}", userId);
            throw invalidToken();
        }

        var authority = new SimpleGrantedAuthority("ROLE_" + user.getRole().name());
        return new UsernamePasswordAuthenticationToken(user, jwt, List.of(authority));
    }

    // A valid signature is not enough: the user must still exist and be active (A4).
    // Throwing keeps Spring Security in charge of the 401 response.
    private OAuth2AuthenticationException invalidToken() {
        return new OAuth2AuthenticationException(
                new OAuth2Error("invalid_token", "User is unknown or inactive", null));
    }
}
