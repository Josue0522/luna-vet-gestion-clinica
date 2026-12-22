package com.lunavet.api.clinic;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
@Profile("local")
public final class LocalClinicContext implements ClinicContext {

    private static final String ACTIVE_CLINIC_SESSION_KEY = "lunavet.activeClinicId";
    private static final String RESOLVED_CLINIC_REQUEST_KEY = LocalClinicContext.class.getName() + ".clinicId";

    private final JdbcTemplate jdbcTemplate;

    public LocalClinicContext(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public long clinicId() {
        HttpServletRequest request = request();
        if (request.getAttribute(RESOLVED_CLINIC_REQUEST_KEY) instanceof Long clinicId) {
            return requireExpectedClinic(request, clinicId);
        }
        long userId = userId();
        HttpSession session = request.getSession(true);
        Object selected = session.getAttribute(ACTIVE_CLINIC_SESSION_KEY);
        if (selected instanceof Number number && belongsToClinic(userId, number.longValue())) {
            long clinicId = number.longValue();
            request.setAttribute(RESOLVED_CLINIC_REQUEST_KEY, clinicId);
            return requireExpectedClinic(request, clinicId);
        }
        session.removeAttribute(ACTIVE_CLINIC_SESSION_KEY);
        List<Long> memberships = jdbcTemplate.query(
                "SELECT clinic_id FROM clinic_memberships WHERE user_id = ? ORDER BY created_at, clinic_id",
                (rs, rowNum) -> rs.getLong("clinic_id"), userId);
        if (memberships.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Esta cuenta todavía no pertenece a una clínica.");
        }
        long firstClinicId = memberships.getFirst();
        session.setAttribute(ACTIVE_CLINIC_SESSION_KEY, firstClinicId);
        request.setAttribute(RESOLVED_CLINIC_REQUEST_KEY, firstClinicId);
        return requireExpectedClinic(request, firstClinicId);
    }

    @Override
    public ClinicRole role() {
        List<ClinicRole> roles = jdbcTemplate.query(
                "SELECT role FROM clinic_memberships WHERE user_id = ? AND clinic_id = ?",
                (rs, index) -> ClinicRole.valueOf(rs.getString("role")), userId(), clinicId());
        if (roles.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tu cuenta ya no tiene acceso a esta clínica.");
        }
        return roles.getFirst();
    }

    private static long requireExpectedClinic(HttpServletRequest request, long clinicId) {
        String expected = request.getHeader("X-LunaVet-Clinic");
        if (expected != null && !expected.equals(Long.toString(clinicId))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Cambió la clínica activa de tu sesión. Vuelve a seleccionarla e inténtalo de nuevo.");
        }
        return clinicId;
    }

    @Override
    public long userId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Inicia sesión para continuar.");
        }
        List<Long> userIds = jdbcTemplate.query(
                "SELECT id FROM app_users WHERE lower(btrim(email)) = lower(btrim(?)) AND active = TRUE",
                (rs, rowNum) -> rs.getLong("id"), authentication.getName());
        if (userIds.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "La cuenta ya no está disponible.");
        }
        return userIds.getFirst();
    }

    public void selectClinic(long clinicId) {
        if (!belongsToClinic(userId(), clinicId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Clínica no encontrada en esta cuenta.");
        }
        HttpServletRequest request = request();
        request.getSession(true).setAttribute(ACTIVE_CLINIC_SESSION_KEY, clinicId);
        request.setAttribute(RESOLVED_CLINIC_REQUEST_KEY, clinicId);
    }

    private boolean belongsToClinic(long userId, long clinicId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM clinic_memberships WHERE user_id = ? AND clinic_id = ?",
                Integer.class, userId, clinicId);
        return count != null && count > 0;
    }

    private static HttpServletRequest request() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            return attributes.getRequest();
        }
        throw new IllegalStateException("No hay una solicitud HTTP activa para resolver la clínica.");
    }
}
