package com.lunavet.api.owners;

import com.lunavet.api.clinic.ClinicContext;
import com.lunavet.api.clinic.ClinicRole;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("local")
public class OwnerService {

    private static final String SELECT_OWNERS = """
            SELECT o.id, o.full_name, o.phone, o.email, o.created_at, COUNT(p.id) AS pet_count
            FROM owners o
            LEFT JOIN pets p ON p.owner_id = o.id AND p.clinic_id = o.clinic_id
            WHERE o.clinic_id = ?
            """;

    private static final RowMapper<OwnerResponse> OWNER_MAPPER = OwnerService::mapOwner;

    private final JdbcTemplate jdbcTemplate;
    private final ClinicContext clinicContext;

    public OwnerService(JdbcTemplate jdbcTemplate, ClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
    }

    @Transactional(readOnly = true)
    public List<OwnerResponse> findAll(String search) {
        String term = search == null ? "" : search.trim();
        String sql = SELECT_OWNERS;
        if (!term.isEmpty()) {
            sql += " AND (o.full_name ILIKE ? OR o.phone ILIKE ? OR COALESCE(o.email, '') ILIKE ?)";
        }
        sql += " GROUP BY o.id ORDER BY lower(o.full_name), o.id";

        if (term.isEmpty()) {
            return jdbcTemplate.query(sql, OWNER_MAPPER, clinicContext.clinicId());
        }
        String pattern = "%" + term + "%";
        return jdbcTemplate.query(sql, OWNER_MAPPER, clinicContext.clinicId(), pattern, pattern, pattern);
    }

    @Transactional(readOnly = true)
    public OwnerResponse findById(long id) {
        return findInClinic(id);
    }

    @Transactional
    public OwnerResponse create(OwnerRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST);
        Long id = jdbcTemplate.queryForObject("""
                INSERT INTO owners (clinic_id, full_name, phone, email)
                VALUES (?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                clinicContext.clinicId(), clean(request.fullName()), clean(request.phone()), cleanOptional(request.email()));
        return findInClinic(id);
    }

    @Transactional
    public OwnerResponse update(long id, OwnerRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST);
        int updated = jdbcTemplate.update("""
                UPDATE owners
                SET full_name = ?, phone = ?, email = ?
                WHERE id = ? AND clinic_id = ?
                """, clean(request.fullName()), clean(request.phone()), cleanOptional(request.email()),
                id, clinicContext.clinicId());
        if (updated == 0) {
            throw notFound();
        }
        return findInClinic(id);
    }

    @Transactional
    public void delete(long id) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN);
        if (!exists(id)) {
            throw notFound();
        }
        try {
            jdbcTemplate.update("DELETE FROM owners WHERE id = ? AND clinic_id = ?", id, clinicContext.clinicId());
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "No se puede eliminar un propietario que tiene mascotas registradas.");
        }
    }

    private OwnerResponse findInClinic(long id) {
        List<OwnerResponse> owners = jdbcTemplate.query(
                SELECT_OWNERS + " AND o.id = ? GROUP BY o.id",
                OWNER_MAPPER,
                clinicContext.clinicId(), id);
        if (owners.isEmpty()) {
            throw notFound();
        }
        return owners.getFirst();
    }

    private boolean exists(long id) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM owners WHERE id = ? AND clinic_id = ?",
                Integer.class,
                id, clinicContext.clinicId());
        return count != null && count > 0;
    }

    private static OwnerResponse mapOwner(ResultSet rs, int rowNum) throws SQLException {
        return new OwnerResponse(
                rs.getLong("id"),
                rs.getString("full_name"),
                rs.getString("phone"),
                rs.getString("email"),
                rs.getLong("pet_count"),
                rs.getObject("created_at", java.time.OffsetDateTime.class));
    }

    private static String clean(String value) {
        return value.trim();
    }

    private static String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Propietario no encontrado en esta clínica.");
    }
}
