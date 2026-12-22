package com.lunavet.api.pets;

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
public class PetService {

    private static final String SELECT_PETS = """
            SELECT p.id, p.name, p.species, p.breed, p.birth_date, p.owner_id,
                   o.full_name AS owner_name, o.phone AS owner_phone, p.created_at
            FROM pets p
            JOIN owners o ON o.id = p.owner_id AND o.clinic_id = p.clinic_id
            WHERE p.clinic_id = ?
            """;

    private static final RowMapper<PetResponse> PET_MAPPER = PetService::mapPet;

    private final JdbcTemplate jdbcTemplate;
    private final ClinicContext clinicContext;

    public PetService(JdbcTemplate jdbcTemplate, ClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
    }

    @Transactional(readOnly = true)
    public List<PetResponse> findAll(String search) {
        String term = search == null ? "" : search.trim();
        String sql = SELECT_PETS;
        if (!term.isEmpty()) {
            sql += " AND (p.name ILIKE ? OR COALESCE(p.species, '') ILIKE ? "
                    + "OR p.breed ILIKE ? OR o.full_name ILIKE ?)";
        }
        sql += " ORDER BY lower(p.name), p.id";

        if (term.isEmpty()) {
            return jdbcTemplate.query(sql, PET_MAPPER, clinicContext.clinicId());
        }
        String pattern = "%" + term + "%";
        return jdbcTemplate.query(sql, PET_MAPPER, clinicContext.clinicId(), pattern, pattern, pattern, pattern);
    }

    @Transactional(readOnly = true)
    public PetResponse findById(long id) {
        return findInClinic(id);
    }

    @Transactional
    public PetResponse create(PetRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST);
        requireOwner(request.ownerId());
        Long id = jdbcTemplate.queryForObject("""
                INSERT INTO pets (clinic_id, owner_id, name, species, breed, birth_date)
                VALUES (?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                clinicContext.clinicId(), request.ownerId(), clean(request.name()), cleanOptional(request.species()),
                breedOrMixed(request.breed()), request.birthDate());
        return findInClinic(id);
    }

    @Transactional
    public PetResponse update(long id, PetRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST);
        requireOwner(request.ownerId());
        int updated = jdbcTemplate.update("""
                UPDATE pets
                SET owner_id = ?, name = ?, species = ?, breed = ?, birth_date = ?
                WHERE id = ? AND clinic_id = ?
                """, request.ownerId(), clean(request.name()), cleanOptional(request.species()),
                breedOrMixed(request.breed()), request.birthDate(), id, clinicContext.clinicId());
        if (updated == 0) {
            throw notFound();
        }
        return findInClinic(id);
    }

    @Transactional
    public void delete(long id) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN);
        int deleted;
        try {
            deleted = jdbcTemplate.update("DELETE FROM pets WHERE id = ? AND clinic_id = ?", id, clinicContext.clinicId());
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "No se puede eliminar una mascota que tiene citas registradas.");
        }
        if (deleted == 0) {
            throw notFound();
        }
    }

    private PetResponse findInClinic(long id) {
        List<PetResponse> pets = jdbcTemplate.query(
                SELECT_PETS + " AND p.id = ?",
                PET_MAPPER,
                clinicContext.clinicId(), id);
        if (pets.isEmpty()) {
            throw notFound();
        }
        return pets.getFirst();
    }

    private void requireOwner(long ownerId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM owners WHERE id = ? AND clinic_id = ?",
                Integer.class,
                ownerId, clinicContext.clinicId());
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Propietario no encontrado en esta clínica.");
        }
    }

    private static PetResponse mapPet(ResultSet rs, int rowNum) throws SQLException {
        return new PetResponse(
                rs.getLong("id"),
                rs.getString("name"),
                rs.getString("species"),
                rs.getString("breed"),
                rs.getObject("birth_date", java.time.LocalDate.class),
                rs.getLong("owner_id"),
                rs.getString("owner_name"),
                rs.getString("owner_phone"),
                rs.getObject("created_at", java.time.OffsetDateTime.class));
    }

    private static String clean(String value) {
        return value.trim();
    }

    private static String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String breedOrMixed(String breed) {
        return breed == null || breed.isBlank() ? "Mestizo" : breed.trim();
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Mascota no encontrada en esta clínica.");
    }
}
