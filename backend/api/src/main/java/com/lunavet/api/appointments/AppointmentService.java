package com.lunavet.api.appointments;

import com.lunavet.api.clinic.ClinicContext;
import com.lunavet.api.clinic.ClinicRole;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("local")
public class AppointmentService {

    private static final String SELECT_APPOINTMENTS = """
            SELECT a.id, a.pet_id, a.appointment_date, a.appointment_time, a.source_turn,
                   a.service_name, a.status, a.price, a.observations,
                   p.name AS pet_name, p.species, p.breed,
                   o.full_name AS owner_name, o.phone AS owner_phone
            FROM appointments a
            JOIN pets p ON p.id = a.pet_id AND p.clinic_id = a.clinic_id
            JOIN owners o ON o.id = p.owner_id AND o.clinic_id = p.clinic_id
            WHERE a.clinic_id = ?
            """;

    private static final RowMapper<AppointmentResponse> APPOINTMENT_MAPPER = AppointmentService::mapAppointment;

    private final JdbcTemplate jdbcTemplate;
    private final ClinicContext clinicContext;
    private final AppointmentSchedulingService schedulingService;

    public AppointmentService(
            JdbcTemplate jdbcTemplate,
            ClinicContext clinicContext,
            AppointmentSchedulingService schedulingService) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
        this.schedulingService = schedulingService;
    }

    @Transactional(readOnly = true)
    public List<AppointmentResponse> findAll(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from) || ChronoUnit.DAYS.between(from, to) > 92) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Indica un rango de fechas válido de hasta 93 días.");
        }
        return jdbcTemplate.query(
                SELECT_APPOINTMENTS + " AND a.appointment_date BETWEEN ? AND ? ORDER BY a.appointment_date, a.appointment_time NULLS LAST, a.id",
                APPOINTMENT_MAPPER, clinicContext.clinicId(), from, to);
    }

    @Transactional
    public AppointmentResponse create(AppointmentRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN);
        long clinicId = clinicContext.clinicId();
        requirePet(request.petId(), clinicId);
        String status = request.status() == null || request.status().isBlank() ? "Confirmada" : request.status();
        if (schedulingService.isConfigured(clinicId) && !status.equals("Cancelada") && !status.equals("Completada")) {
            schedulingService.requireAvailable(clinicId, request.appointmentDate(), request.appointmentTime(),
                    request.serviceName(), null);
        }
        return insert(request, clinicId, status);
    }

    @Transactional
    public AppointmentResponse book(AppointmentRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST);
        long clinicId = clinicContext.clinicId();
        requirePet(request.petId(), clinicId);
        schedulingService.requireAvailable(clinicId, request.appointmentDate(), request.appointmentTime(),
                request.serviceName(), null);
        return insert(request, clinicId, "Confirmada");
    }

    private AppointmentResponse insert(AppointmentRequest request, long clinicId, String status) {
        Long id = jdbcTemplate.queryForObject("""
                INSERT INTO appointments (
                    clinic_id, pet_id, appointment_date, appointment_time,
                    service_name, status, price, observations
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """, Long.class,
                clinicId,
                request.petId(),
                request.appointmentDate(),
                request.appointmentTime(),
                request.serviceName().trim(),
                status,
                request.price(),
                cleanOptional(request.observations()));
        return findByIdInClinic(id, clinicId);
    }

    @Transactional
    public AppointmentResponse reschedule(long id, AppointmentScheduleRequest request) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN, ClinicRole.RECEPTIONIST);
        long clinicId = clinicContext.clinicId();
        List<RescheduleDetails> details = jdbcTemplate.query("""
                SELECT service_name, status FROM appointments WHERE id = ? AND clinic_id = ?
                """, (rs, rowNum) -> new RescheduleDetails(rs.getString("service_name"), rs.getString("status")),
                id, clinicId);
        if (details.isEmpty()) throw notFound();
        RescheduleDetails current = details.getFirst();
        if (current.status().equals("Cancelada") || current.status().equals("Completada")
                || current.status().equals("En consulta")) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Solo se pueden reagendar citas pendientes o confirmadas.");
        }
        schedulingService.requireAvailable(clinicId, request.appointmentDate(), request.appointmentTime(),
                current.serviceName(), id);
        jdbcTemplate.update("""
                UPDATE appointments SET appointment_date = ?, appointment_time = ?
                WHERE id = ? AND clinic_id = ?
                """, request.appointmentDate(), request.appointmentTime(), id, clinicId);
        return findByIdInClinic(id, clinicId);
    }

    @Transactional
    public AppointmentResponse updateStatus(long id, AppointmentStatusRequest request) {
        long clinicId = clinicContext.clinicId();
        ClinicRole role = clinicContext.role();
        String target = request.status();
        List<String> allowedFrom = switch (role) {
            case CLINIC_ADMIN -> List.of("", "");
            case RECEPTIONIST -> switch (target) {
                case "Confirmada" -> List.of("Pendiente", "Pendiente");
                case "Cancelada" -> List.of("Pendiente", "Confirmada");
                default -> List.of();
            };
            case VETERINARIAN -> switch (target) {
                case "En consulta" -> List.of("Pendiente", "Confirmada");
                case "Completada" -> List.of("En consulta", "En consulta");
                default -> List.of();
            };
        };
        if (allowedFrom.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tu rol no puede aplicar este estado a una cita.");
        }
        int updated = jdbcTemplate.update(
                "UPDATE appointments SET status = ? WHERE id = ? AND clinic_id = ? AND (? OR status IN (?, ?))",
                target, id, clinicId, role == ClinicRole.CLINIC_ADMIN, allowedFrom.get(0), allowedFrom.get(1));
        if (updated == 0) {
            findByIdInClinic(id, clinicId);
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La cita ya no permite este cambio de estado.");
        }
        return findByIdInClinic(id, clinicId);
    }

    private void requirePet(long petId, long clinicId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pets WHERE id = ? AND clinic_id = ?",
                Integer.class, petId, clinicId);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "La mascota no está registrada en esta clínica.");
        }
    }

    private AppointmentResponse findByIdInClinic(long id, long clinicId) {
        List<AppointmentResponse> appointments = jdbcTemplate.query(
                SELECT_APPOINTMENTS + " AND a.id = ?",
                APPOINTMENT_MAPPER, clinicId, id);
        if (appointments.isEmpty()) {
            throw notFound();
        }
        return appointments.getFirst();
    }

    private static AppointmentResponse mapAppointment(ResultSet rs, int rowNum) throws SQLException {
        return new AppointmentResponse(
                rs.getLong("id"),
                rs.getLong("pet_id"),
                rs.getObject("appointment_date", LocalDate.class),
                rs.getObject("appointment_time", java.time.LocalTime.class),
                (Integer) rs.getObject("source_turn"),
                rs.getString("pet_name"),
                rs.getString("species"),
                rs.getString("breed"),
                rs.getString("owner_name"),
                rs.getString("owner_phone"),
                rs.getString("service_name"),
                rs.getString("status"),
                rs.getBigDecimal("price"),
                rs.getString("observations"));
    }

    private static String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND,
                "Cita no encontrada en esta clínica.");
    }

    private record RescheduleDetails(String serviceName, String status) { }
}
