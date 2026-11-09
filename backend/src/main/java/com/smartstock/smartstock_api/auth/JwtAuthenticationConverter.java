package com.smartstock.smartstock_api.auth;

import com.smartstock.smartstock_api.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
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
            return null;
        }

        var user = userRepository.findById(userId).orElse(null);
        if (user == null || !user.isActive()) {
            log.debug("JWT references unknown or inactive user id={}", userId);
            return null;
        }

        var authority = new SimpleGrantedAuthority("ROLE_" + user.getRole().name());
        return new UsernamePasswordAuthenticationToken(user, jwt, List.of(authority));
    }
}
