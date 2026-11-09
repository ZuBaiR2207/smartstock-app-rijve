package com.smartstock.smartstock_api.user;

import com.smartstock.smartstock_api.common.ConflictException;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> listAll() {
        return userRepository.findAll().stream()
                .map(UserResponse::from)
                .toList();
    }

    public UserResponse create(CreateUserRequest req) {
        if (userRepository.existsByEmail(req.email())) {
            throw new ConflictException("Email already in use: " + req.email());
        }
        User user = new User();
        user.setName(req.name());
        user.setEmail(req.email());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(req.role());
        user.setActive(true);
        return UserResponse.from(userRepository.save(user));
    }

    public UserResponse patch(Long id, PatchUserRequest req, Long requesterId) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("User not found: " + id));

        if (req.active() != null && !req.active()) {
            if (id.equals(requesterId)) {
                throw new ConflictException("You cannot deactivate your own account");
            }
            if (user.getRole() == Role.OWNER
                    && userRepository.countByRoleAndActiveTrue(Role.OWNER) <= 1) {
                throw new ConflictException("Cannot deactivate the last active OWNER");
            }
        }

        if (req.role() != null && req.role() != user.getRole()) {
            if (id.equals(requesterId)) {
                throw new ConflictException("You cannot change your own role");
            }
            if (user.getRole() == Role.OWNER
                    && req.role() != Role.OWNER
                    && userRepository.countByRoleAndActiveTrue(Role.OWNER) <= 1) {
                throw new ConflictException("Cannot demote the last active OWNER");
            }
        }

        if (req.role() != null) user.setRole(req.role());
        if (req.active() != null) user.setActive(req.active());

        return UserResponse.from(userRepository.save(user));
    }
}
