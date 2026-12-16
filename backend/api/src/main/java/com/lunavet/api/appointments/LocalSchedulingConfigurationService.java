package com.lunavet.api.appointments;

import com.lunavet.api.clinic.ClinicContext;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("local")
public class LocalSchedulingConfigurationService {

    private final JdbcTemplate jdbcTemplate;
    private final ClinicContext clinicContext;

    public LocalSchedulingConfigurationService(JdbcTemplate jdbcTemplate, ClinicContext clinicContext) {
        this.jdbcTemplate = jdbcTemplate;
        this.clinicContext = clinicContext;
    }

    @Transactional(readOnly = true)
    public SchedulingConfigurationResponse get() {
        long clinicId = clinicContext.clinicId();
        List<ScheduleDefaults> settings = jdbcTemplate.query(
                "SELECT slot_step_minutes, default_duration_minutes FROM clinic_scheduling_config WHERE clinic_id = ?",
                (rs, rowNum) -> new ScheduleDefaults(
                        rs.getInt("slot_step_minutes"), rs.getInt("default_duration_minutes")), clinicId);
        boolean configured = !settings.isEmpty();
        int slotStep = configured ? settings.getFirst().slotStepMinutes() : 15;
        int defaultDuration = configured ? settings.getFirst().defaultDurationMinutes() : 30;
        List<BusinessHoursPeriodResponse> hours = jdbcTemplate.query("""
                SELECT id, day_of_week, opens_at, closes_at
                FROM clinic_business_hours WHERE clinic_id = ?
                ORDER BY day_of_week, opens_at
                """, LocalSchedulingConfigurationService::mapHours, clinicId);
        List<ClinicServiceSettingResponse> services = jdbcTemplate.query("""
                SELECT id, name, duration_minutes, active
                FROM clinic_services WHERE clinic_id = ?
                ORDER BY lower(name), id
                """, (rs, rowNum) -> new ClinicServiceSettingResponse(
                rs.getLong("id"), rs.getString("name"), rs.getInt("duration_minutes"), rs.getBoolean("active")), clinicId);
        return new SchedulingConfigurationResponse(configured, slotStep, defaultDuration, hours, services);
    }

    @Transactional
    public SchedulingConfigurationResponse save(SchedulingConfigurationRequest request) {
        validate(request);
        long clinicId = clinicContext.clinicId();
        requireClinicAdmin(clinicId);
        jdbcTemplate.update("""
                INSERT INTO clinic_scheduling_config (clinic_id, slot_step_minutes, default_duration_minutes)
                VALUES (?, ?, ?)
                ON CONFLICT (clinic_id) DO UPDATE SET
                    slot_step_minutes = EXCLUDED.slot_step_minutes,
                    default_duration_minutes = EXCLUDED.default_duration_minutes,
                    updated_at = NOW()
                """, clinicId, request.slotStepMinutes(), request.defaultDurationMinutes());
        jdbcTemplate.update("DELETE FROM clinic_business_hours WHERE clinic_id = ?", clinicId);
        jdbcTemplate.update("DELETE FROM clinic_services WHERE clinic_id = ?", clinicId);
        jdbcTemplate.batchUpdate("""
                INSERT INTO clinic_business_hours (clinic_id, day_of_week, opens_at, closes_at)
                VALUES (?, ?, ?, ?)
                """, request.businessHours(), request.businessHours().size(),
                (statement, row) -> {
                    statement.setLong(1, clinicId);
                    statement.setInt(2, row.dayOfWeek());
                    statement.setObject(3, row.opensAt());
                    statement.setObject(4, row.closesAt());
                });
        jdbcTemplate.batchUpdate("""
                INSERT INTO clinic_services (clinic_id, name, duration_minutes)
                VALUES (?, ?, ?)
                """, request.services(), request.services().size(),
                (statement, row) -> {
                    statement.setLong(1, clinicId);
                    statement.setString(2, row.name().trim());
                    statement.setInt(3, row.durationMinutes());
                });
        return get();
    }

    private void requireClinicAdmin(long clinicId) {
        Integer count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM clinic_memberships
                WHERE user_id = ? AND clinic_id = ? AND role = 'CLINIC_ADMIN'
                """, Integer.class, clinicContext.userId(), clinicId);
        if (count == null || count == 0) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Solo la administradora puede cambiar el horario de la clínica.");
        }
    }

    private static void validate(SchedulingConfigurationRequest request) {
        Set<String> names = new HashSet<>();
        for (ClinicServiceSettingRequest service : request.services()) {
            String key = service.name().trim().toLowerCase(Locale.ROOT);
            if (!names.add(key)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Cada servicio debe tener un nombre distinto.");
            }
        }
        Map<Integer, List<BusinessHoursPeriodRequest>> byDay = request.businessHours().stream()
                .collect(Collectors.groupingBy(BusinessHoursPeriodRequest::dayOfWeek));
        for (List<BusinessHoursPeriodRequest> periods : byDay.values()) {
            List<BusinessHoursPeriodRequest> ordered = new ArrayList<>(periods);
            ordered.sort(Comparator.comparing(BusinessHoursPeriodRequest::opensAt));
            LocalTime previousClose = null;
            for (BusinessHoursPeriodRequest period : ordered) {
                if (!period.closesAt().isAfter(period.opensAt())) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "La hora de cierre debe ser posterior a la hora de apertura.");
                }
                if (previousClose != null && period.opensAt().isBefore(previousClose)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Los intervalos de un mismo día no pueden superponerse.");
                }
                previousClose = period.closesAt();
            }
        }
    }

    private static BusinessHoursPeriodResponse mapHours(ResultSet rs, int rowNum) throws SQLException {
        return new BusinessHoursPeriodResponse(
                rs.getLong("id"), rs.getInt("day_of_week"),
                rs.getObject("opens_at", LocalTime.class), rs.getObject("closes_at", LocalTime.class));
    }

    private record ScheduleDefaults(int slotStepMinutes, int defaultDurationMinutes) { }
}
