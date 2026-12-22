package com.lunavet.api.clinic;

import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local")
public class LocalClinicService {

    private static final String DEFAULT_TIMEZONE = "America/Guayaquil";

    private final JdbcTemplate jdbcTemplate;
    private final LocalClinicContext clinicContext;

    public LocalClinicService(JdbcTemplate jdbcTemplate, LocalClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
    }

    @Transactional(readOnly = true)
    public LocalClinicWorkspaceResponse getWorkspace() {
        long userId = clinicContext.userId();
        List<LocalClinicResponse> clinics = jdbcTemplate.query("""
                SELECT c.id, c.name, c.timezone, m.role
                FROM clinics c
                JOIN clinic_memberships m ON m.clinic_id = c.id
                WHERE m.user_id = ?
                ORDER BY m.created_at, c.id
                """,
                (rs, rowNum) -> new LocalClinicResponse(
                        rs.getLong("id"), rs.getString("name"), rs.getString("timezone"), rs.getString("role")),
                userId);
        return new LocalClinicWorkspaceResponse(clinics, clinics.isEmpty() ? null : clinicContext.clinicId());
    }

    @Transactional
    public LocalClinicWorkspaceResponse create(CreateLocalClinicRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN);
        String name = request.name().trim();
        String timezone = request.timezone() == null || request.timezone().isBlank()
                ? DEFAULT_TIMEZONE
                : request.timezone().trim();
        Long clinicId = jdbcTemplate.queryForObject(
                "INSERT INTO clinics (name, timezone) VALUES (?, ?) RETURNING id",
                Long.class, name, timezone);
        jdbcTemplate.update("""
                INSERT INTO clinic_memberships (user_id, clinic_id, role)
                VALUES (?, ?, 'CLINIC_ADMIN')
                """, clinicContext.userId(), clinicId);
        clinicContext.selectClinic(clinicId);
        return getWorkspace();
    }

    @Transactional(readOnly = true)
    public LocalClinicWorkspaceResponse select(long clinicId) {
        clinicContext.selectClinic(clinicId);
        return getWorkspace();
    }

}
