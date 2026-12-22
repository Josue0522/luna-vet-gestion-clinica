package com.lunavet.api.imports;

import com.lunavet.api.clinic.ClinicContext;
import com.lunavet.api.clinic.ClinicRole;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local")
public class PatientImportService {

    private final JdbcTemplate jdbcTemplate;
    private final ClinicContext clinicContext;

    public PatientImportService(JdbcTemplate jdbcTemplate, ClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
    }

    @Transactional
    public PatientImportResponse importRows(PatientImportRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN);
        long clinicId = clinicContext.clinicId();
        int ownersCreated = 0;
        int petsCreated = 0;
        int duplicatesSkipped = 0;
        Map<String, Long> ownerIds = new HashMap<>();

        for (PatientImportRowRequest row : request.rows()) {
            String ownerName = row.ownerName().trim();
            String phone = row.phone().trim();
            String email = cleanOptional(row.email());
            String petName = row.petName().trim();
            String species = cleanOptional(row.species());
            String breed = row.breed() == null || row.breed().isBlank() ? "Mestizo" : row.breed().trim();

            String ownerKey = ownerName.toLowerCase(Locale.ROOT) + "\u0000" + phone.toLowerCase(Locale.ROOT);
            Long ownerId = ownerIds.get(ownerKey);
            if (ownerId == null) {
                List<Long> matchingOwners = jdbcTemplate.query(
                        "SELECT id FROM owners WHERE clinic_id = ? AND lower(btrim(full_name)) = lower(?) AND lower(btrim(phone)) = lower(?) ORDER BY id LIMIT 1",
                        (rs, rowNum) -> rs.getLong("id"), clinicId, ownerName, phone);
                if (matchingOwners.isEmpty()) {
                    ownerId = jdbcTemplate.queryForObject("""
                            INSERT INTO owners (clinic_id, full_name, phone, email)
                            VALUES (?, ?, ?, ?)
                            RETURNING id
                            """, Long.class, clinicId, ownerName, phone, email);
                    ownersCreated++;
                } else {
                    ownerId = matchingOwners.getFirst();
                    if (email != null) {
                        jdbcTemplate.update("UPDATE owners SET email = ? WHERE id = ? AND clinic_id = ? AND email IS NULL",
                                email, ownerId, clinicId);
                    }
                }
                ownerIds.put(ownerKey, ownerId);
            } else if (email != null) {
                jdbcTemplate.update("UPDATE owners SET email = ? WHERE id = ? AND clinic_id = ? AND email IS NULL",
                        email, ownerId, clinicId);
            }

            Integer existingPets = jdbcTemplate.queryForObject("""
                    SELECT COUNT(*) FROM pets
                    WHERE clinic_id = ? AND owner_id = ? AND lower(btrim(name)) = lower(?)
                    """, Integer.class, clinicId, ownerId, petName);
            if (existingPets != null && existingPets > 0) {
                duplicatesSkipped++;
                continue;
            }

            jdbcTemplate.update("""
                    INSERT INTO pets (clinic_id, owner_id, name, species, breed)
                    VALUES (?, ?, ?, ?, ?)
                    """, clinicId, ownerId, petName, species, breed);
            petsCreated++;
        }

        return new PatientImportResponse(request.rows().size(), ownersCreated, petsCreated, duplicatesSkipped);
    }

    private static String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
