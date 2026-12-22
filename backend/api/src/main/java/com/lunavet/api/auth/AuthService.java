package com.lunavet.api.auth;

import com.lunavet.api.clinic.ClinicContext;
import com.lunavet.api.clinic.LocalClinicResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("local")
public class AuthService {

    private static final String DEFAULT_TIMEZONE = "America/Guayaquil";

    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final ClinicContext clinicContext;

    public AuthService(JdbcTemplate jdbcTemplate, PasswordEncoder passwordEncoder, ClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.clinicContext = clinicContext;
    }

    @Transactional
    public ClinicRegistrationResponse registerClinic(ClinicRegistrationRequest request) {
        String clinicName = request.clinicName().trim();
        String administratorName = request.administratorName().trim();
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String password = request.password();
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "La contraseña no puede superar 72 bytes en UTF-8; usa una más corta.");
        }

        Integer existing = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM app_users WHERE lower(btrim(email)) = ?", Integer.class, email);
        if (existing != null && existing > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe una cuenta con ese correo.");
        }

        try {
            Long userId = jdbcTemplate.queryForObject("""
                    INSERT INTO app_users (full_name, email, password_hash)
                    VALUES (?, ?, ?)
                    RETURNING id
                    """, Long.class, administratorName, email, passwordEncoder.encode(password));
            Long clinicId = jdbcTemplate.queryForObject("""
                    INSERT INTO clinics (name, timezone)
                    VALUES (?, ?)
                    RETURNING id
                    """, Long.class, clinicName, DEFAULT_TIMEZONE);
            jdbcTemplate.update("""
                    INSERT INTO clinic_memberships (user_id, clinic_id, role)
                    VALUES (?, ?, 'CLINIC_ADMIN')
                    """, userId, clinicId);
            return new ClinicRegistrationResponse(userId, clinicId,
                    "Cuenta administradora y clínica creadas. Inicia sesión para continuar.");
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe una cuenta con ese correo.");
        }
    }

    @Transactional(readOnly = true)
    public AuthSessionResponse currentSession(String email) {
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        List<UserIdentity> identities = jdbcTemplate.query("""
                SELECT id, full_name, email
                FROM app_users
                WHERE lower(btrim(email)) = ? AND active = TRUE
                """, (rs, rowNum) -> new UserIdentity(
                rs.getLong("id"), rs.getString("full_name"), rs.getString("email")), normalizedEmail);
        if (identities.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "La cuenta ya no está disponible.");
        }
        UserIdentity user = identities.getFirst();
        List<LocalClinicResponse> clinics = jdbcTemplate.query("""
                SELECT c.id, c.name, c.timezone, m.role
                FROM clinics c
                JOIN clinic_memberships m ON m.clinic_id = c.id
                WHERE m.user_id = ?
                ORDER BY m.created_at, c.id
                """, (rs, rowNum) -> new LocalClinicResponse(
                rs.getLong("id"), rs.getString("name"), rs.getString("timezone"), rs.getString("role")), user.id());
        return new AuthSessionResponse(user.id(), user.fullName(), user.email(), clinics,
                clinics.isEmpty() ? null : clinicContext.clinicId());
    }

    private record UserIdentity(long id, String fullName, String email) {
    }
}
