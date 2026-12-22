package com.lunavet.api.imports;

import com.lunavet.api.clinic.ClinicContext;
import com.lunavet.api.clinic.ClinicRole;
import java.time.LocalDate;
import java.time.ZoneId;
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
public class GroomingImportService {

    private final JdbcTemplate jdbcTemplate;
    private final ClinicContext clinicContext;

    public GroomingImportService(JdbcTemplate jdbcTemplate, ClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
    }

    @Transactional
    public GroomingImportResponse importRows(GroomingImportRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN);
        long clinicId = clinicContext.clinicId();
        String timezone = jdbcTemplate.queryForObject(
                "SELECT timezone FROM clinics WHERE id = ?", String.class, clinicId);
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        int ownersCreated = 0;
        int petsCreated = 0;
        int appointmentsCreated = 0;
        int duplicatesSkipped = 0;
        Map<String, Long> ownerIds = new HashMap<>();
        Map<String, Long> petIds = new HashMap<>();

        for (GroomingImportRowRequest row : request.rows()) {
            String ownerName = row.ownerName().trim();
            String phone = row.phone().trim();
            String petName = row.petName().trim();
            String ownerKey = ownerName.toLowerCase(Locale.ROOT) + "\u0000" + phone.toLowerCase(Locale.ROOT);
            Long ownerId = ownerIds.get(ownerKey);
            if (ownerId == null) {
                List<Long> matches = jdbcTemplate.query(
                        "SELECT id FROM owners WHERE clinic_id = ? AND lower(btrim(full_name)) = lower(?) AND lower(btrim(phone)) = lower(?) ORDER BY id LIMIT 1",
                        (rs, rowNum) -> rs.getLong("id"), clinicId, ownerName, phone);
                if (matches.isEmpty()) {
                    ownerId = jdbcTemplate.queryForObject("""
                            INSERT INTO owners (clinic_id, full_name, phone, email)
                            VALUES (?, ?, ?, ?)
                            RETURNING id
                            """, Long.class, clinicId, ownerName, phone, cleanOptional(row.email()));
                    ownersCreated++;
                } else {
                    ownerId = matches.getFirst();
                    String email = cleanOptional(row.email());
                    if (email != null) {
                        jdbcTemplate.update("UPDATE owners SET email = ? WHERE id = ? AND clinic_id = ? AND email IS NULL",
                                email, ownerId, clinicId);
                    }
                }
                ownerIds.put(ownerKey, ownerId);
            } else {
                String email = cleanOptional(row.email());
                if (email != null) {
                    jdbcTemplate.update("UPDATE owners SET email = ? WHERE id = ? AND clinic_id = ? AND email IS NULL",
                            email, ownerId, clinicId);
                }
            }

            String petKey = ownerId + "\u0000" + petName.toLowerCase(Locale.ROOT);
            Long petId = petIds.get(petKey);
            if (petId == null) {
                List<Long> matches = jdbcTemplate.query(
                        "SELECT id FROM pets WHERE clinic_id = ? AND owner_id = ? AND lower(btrim(name)) = lower(?) ORDER BY id LIMIT 1",
                        (rs, rowNum) -> rs.getLong("id"), clinicId, ownerId, petName);
                String breed = row.breed() == null || row.breed().isBlank() ? "No registrada" : row.breed().trim();
                String species = cleanOptional(row.species());
                if (matches.isEmpty()) {
                    petId = jdbcTemplate.queryForObject("""
                            INSERT INTO pets (clinic_id, owner_id, name, species, breed)
                            VALUES (?, ?, ?, ?, ?)
                            RETURNING id
                            """, Long.class, clinicId, ownerId, petName, species, breed);
                    petsCreated++;
                } else {
                    petId = matches.getFirst();
                    if (species != null) {
                        jdbcTemplate.update("UPDATE pets SET species = ? WHERE id = ? AND clinic_id = ? AND species IS NULL",
                                species, petId, clinicId);
                    }
                    if (row.breed() != null && !row.breed().isBlank()) {
                        jdbcTemplate.update("UPDATE pets SET breed = ? WHERE id = ? AND clinic_id = ? AND lower(btrim(breed)) IN ('mestizo', 'no registrada')",
                                row.breed().trim(), petId, clinicId);
                    }
                }
                petIds.put(petKey, petId);
            }

            String serviceName = cleanOptional(row.serviceName());
            if (serviceName == null) serviceName = serviceName(row.bath(), row.grooming());
            if (isDuplicateAppointment(clinicId, petId, row, serviceName)) {
                duplicatesSkipped++;
                continue;
            }

            String status = row.date().isBefore(today) ? "Completada" : "Pendiente";
            jdbcTemplate.update("""
                    INSERT INTO appointments (
                        clinic_id, pet_id, appointment_date, appointment_time,
                        source_turn, service_name, status, price, observations
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    clinicId, petId, row.date(), row.appointmentTime(), row.turn(), serviceName,
                    status, row.price(), cleanOptional(row.observations()));
            appointmentsCreated++;
        }

        return new GroomingImportResponse(request.rows().size(), ownersCreated, petsCreated,
                appointmentsCreated, duplicatesSkipped);
    }

    private boolean isDuplicateAppointment(long clinicId, long petId, GroomingImportRowRequest row, String serviceName) {
        String sql;
        Object[] args;
        if (row.turn() != null) {
            sql = "SELECT COUNT(*) FROM appointments WHERE clinic_id = ? AND pet_id = ? AND appointment_date = ? AND source_turn = ?";
            args = new Object[] { clinicId, petId, row.date(), row.turn() };
        } else if (row.appointmentTime() != null) {
            sql = "SELECT COUNT(*) FROM appointments WHERE clinic_id = ? AND pet_id = ? AND appointment_date = ? AND appointment_time = ? AND service_name = ?";
            args = new Object[] { clinicId, petId, row.date(), row.appointmentTime(), serviceName };
        } else {
            sql = "SELECT COUNT(*) FROM appointments WHERE clinic_id = ? AND pet_id = ? AND appointment_date = ? AND appointment_time IS NULL AND source_turn IS NULL AND service_name = ?";
            args = new Object[] { clinicId, petId, row.date(), serviceName };
        }
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, args);
        return count != null && count > 0;
    }

    private static String serviceName(boolean bath, boolean grooming) {
        if (bath && grooming) return "Baño y peluquería";
        if (bath) return "Baño";
        if (grooming) return "Peluquería";
        return "Servicio sin especificar";
    }

    private static String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
