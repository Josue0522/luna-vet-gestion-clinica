package com.lunavet.api.appointments;

import com.lunavet.api.clinic.ClinicContext;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("local")
public class AppointmentSchedulingService {

    private final JdbcTemplate jdbcTemplate;
    private final ClinicContext clinicContext;

    public AppointmentSchedulingService(JdbcTemplate jdbcTemplate, ClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
    }

    @Transactional(readOnly = true)
    public AvailabilityResponse availability(LocalDate date, String serviceName, Long excludingAppointmentId) {
        long clinicId = clinicContext.clinicId();
        ScheduleSettings settings = requireSettings(clinicId);
        int duration = serviceDuration(clinicId, serviceName);
        List<LocalTime> times = availableTimes(clinicId, date, duration, settings, excludingAppointmentId);
        return new AvailabilityResponse(date, serviceName.trim(), duration, times);
    }

    @Transactional
    public void requireAvailable(long clinicId, LocalDate date, LocalTime time, String serviceName, Long excludedAppointmentId) {
        ScheduleSettings settings = jdbcTemplate.query("""
                SELECT slot_step_minutes, default_duration_minutes
                FROM clinic_scheduling_config WHERE clinic_id = ? FOR UPDATE
                """, (rs, rowNum) -> new ScheduleSettings(
                rs.getInt("slot_step_minutes"), rs.getInt("default_duration_minutes")), clinicId)
                .stream().findFirst().orElseThrow(AppointmentSchedulingService::configurationRequired);
        int duration = serviceDuration(clinicId, serviceName);
        List<LocalTime> times = availableTimes(clinicId, date, duration, settings, excludedAppointmentId);
        if (!times.contains(time)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Ese horario ya no está disponible. Consulta los horarios libres e inténtalo de nuevo.");
        }
    }

    public boolean isConfigured(long clinicId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM clinic_scheduling_config WHERE clinic_id = ?", Integer.class, clinicId);
        return count != null && count > 0;
    }

    private List<LocalTime> availableTimes(
            long clinicId,
            LocalDate date,
            int duration,
            ScheduleSettings settings,
            Long excludedAppointmentId) {
        if (date == null || date.isBefore(clinicToday(clinicId))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La fecha debe ser hoy o una fecha futura.");
        }
        int weekday = date.getDayOfWeek().getValue();
        List<BusinessPeriod> periods = jdbcTemplate.query("""
                SELECT opens_at, closes_at FROM clinic_business_hours
                WHERE clinic_id = ? AND day_of_week = ? ORDER BY opens_at
                """, (rs, rowNum) -> new BusinessPeriod(
                rs.getObject("opens_at", LocalTime.class), rs.getObject("closes_at", LocalTime.class)), clinicId, weekday);
        List<ExistingAppointment> existing = jdbcTemplate.query("""
                SELECT a.id, a.appointment_time,
                       COALESCE(s.duration_minutes, c.default_duration_minutes) AS duration_minutes
                FROM appointments a
                JOIN clinic_scheduling_config c ON c.clinic_id = a.clinic_id
                LEFT JOIN clinic_services s
                  ON s.clinic_id = a.clinic_id AND lower(btrim(s.name)) = lower(btrim(a.service_name))
                WHERE a.clinic_id = ? AND a.appointment_date = ?
                  AND a.appointment_time IS NOT NULL
                  AND a.status NOT IN ('Cancelada', 'Completada')
                  AND (CAST(? AS BIGINT) IS NULL OR a.id <> CAST(? AS BIGINT))
                """, (rs, rowNum) -> new ExistingAppointment(
                rs.getLong("id"), rs.getObject("appointment_time", LocalTime.class), rs.getInt("duration_minutes")),
                clinicId, date, excludedAppointmentId, excludedAppointmentId);

        LocalTime now = LocalTime.now(clinicZone(clinicId));
        List<LocalTime> available = new ArrayList<>();
        for (BusinessPeriod period : periods) {
            for (LocalTime candidate = period.opensAt();
                    !candidate.plusMinutes(duration).isAfter(period.closesAt());
                    candidate = candidate.plusMinutes(settings.slotStepMinutes())) {
                if (date.equals(clinicToday(clinicId)) && candidate.isBefore(now)) continue;
                LocalTime slotStart = candidate;
                if (existing.stream().noneMatch(item -> overlaps(slotStart, duration, item))) {
                    available.add(candidate);
                }
            }
        }
        return available;
    }

    private int serviceDuration(long clinicId, String serviceName) {
        if (serviceName == null || serviceName.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona un servicio.");
        }
        List<Integer> durations = jdbcTemplate.query("""
                SELECT duration_minutes FROM clinic_services
                WHERE clinic_id = ? AND active = TRUE AND lower(btrim(name)) = lower(btrim(?))
                """, (rs, rowNum) -> rs.getInt("duration_minutes"), clinicId, serviceName);
        if (durations.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "El servicio no está activo en el catálogo de esta clínica.");
        }
        return durations.getFirst();
    }

    private ScheduleSettings requireSettings(long clinicId) {
        return jdbcTemplate.query("""
                SELECT slot_step_minutes, default_duration_minutes
                FROM clinic_scheduling_config WHERE clinic_id = ?
                """, (rs, rowNum) -> new ScheduleSettings(
                rs.getInt("slot_step_minutes"), rs.getInt("default_duration_minutes")), clinicId)
                .stream().findFirst().orElseThrow(AppointmentSchedulingService::configurationRequired);
    }

    private LocalDate clinicToday(long clinicId) {
        return LocalDate.now(clinicZone(clinicId));
    }

    private ZoneId clinicZone(long clinicId) {
        String timezone = jdbcTemplate.queryForObject("SELECT timezone FROM clinics WHERE id = ?", String.class, clinicId);
        try {
            return ZoneId.of(timezone);
        } catch (DateTimeException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "La zona horaria de la clínica debe corregirse antes de agendar.");
        }
    }

    private static boolean overlaps(LocalTime candidateStart, int candidateDuration, ExistingAppointment existing) {
        LocalTime candidateEnd = candidateStart.plusMinutes(candidateDuration);
        LocalTime existingEnd = existing.start().plusMinutes(existing.durationMinutes());
        if (existingEnd.isBefore(existing.start())) existingEnd = LocalTime.MAX;
        return candidateStart.isBefore(existingEnd) && existing.start().isBefore(candidateEnd);
    }

    private static ResponseStatusException configurationRequired() {
        return new ResponseStatusException(HttpStatus.CONFLICT,
                "Configura el horario, la duración predeterminada y los servicios de esta clínica antes de agendar con el asistente.");
    }

    private record ScheduleSettings(int slotStepMinutes, int defaultDurationMinutes) { }
    private record BusinessPeriod(LocalTime opensAt, LocalTime closesAt) { }
    private record ExistingAppointment(long id, LocalTime start, int durationMinutes) { }
}
