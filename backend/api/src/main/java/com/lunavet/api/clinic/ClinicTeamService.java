package com.lunavet.api.clinic;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("local")
public class ClinicTeamService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate jdbc;
    private final LocalClinicContext context;
    private final PasswordEncoder passwordEncoder;

    public ClinicTeamService(JdbcTemplate jdbc, LocalClinicContext context, PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.context = context;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public Team team() {
        context.requireRole(ClinicRole.CLINIC_ADMIN);
        long clinicId = context.clinicId();
        List<Member> members = jdbc.query("""
                SELECT u.id, u.full_name, u.email, m.role
                FROM clinic_memberships m JOIN app_users u ON u.id = m.user_id
                WHERE m.clinic_id = ? ORDER BY u.full_name, u.id
                """, (rs, index) -> new Member(rs.getLong("id"), rs.getString("full_name"),
                rs.getString("email"), ClinicRole.valueOf(rs.getString("role"))), clinicId);
        List<PendingInvitation> invitations = jdbc.query("""
                SELECT id, email, role, expires_at FROM clinic_invitations
                WHERE clinic_id = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
                ORDER BY id DESC
                """, (rs, index) -> new PendingInvitation(rs.getLong("id"), rs.getString("email"),
                ClinicRole.valueOf(rs.getString("role")), rs.getObject("expires_at", OffsetDateTime.class)), clinicId);
        return new Team(context.userId(), members, invitations);
    }

    @Transactional
    public IssuedInvitation invite(String email, ClinicRole role) {
        long clinicId = lockClinicForAdministration();
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        Boolean alreadyMember = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM clinic_memberships m JOIN app_users u ON u.id = m.user_id
                    WHERE m.clinic_id = ? AND lower(btrim(u.email)) = ?
                )
                """, Boolean.class, clinicId, normalizedEmail);
        if (Boolean.TRUE.equals(alreadyMember)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La cuenta ya pertenece a esta clínica.");
        }
        byte[] random = new byte[32];
        RANDOM.nextBytes(random);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        return jdbc.queryForObject("""
                INSERT INTO clinic_invitations (clinic_id, email, role, token_digest, invited_by, expires_at)
                VALUES (?, ?, ?, ?, ?, NOW() + INTERVAL '48 hours')
                ON CONFLICT (clinic_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL
                DO UPDATE SET role = EXCLUDED.role, token_digest = EXCLUDED.token_digest,
                              invited_by = EXCLUDED.invited_by, expires_at = EXCLUDED.expires_at
                RETURNING id, expires_at
                """, (rs, index) -> new IssuedInvitation(rs.getLong("id"), normalizedEmail, role,
                rs.getObject("expires_at", OffsetDateTime.class), token),
                clinicId, normalizedEmail, role.name(), digest(token), context.userId());
    }

    @Transactional
    public void revoke(long invitationId) {
        long clinicId = lockClinicForAdministration();
        int changed = jdbc.update("""
                UPDATE clinic_invitations SET revoked_at = NOW()
                WHERE id = ? AND clinic_id = ? AND accepted_at IS NULL AND revoked_at IS NULL
                """, invitationId, clinicId);
        if (changed == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitación pendiente no encontrada.");
    }

    @Transactional
    public void changeRole(long userId, ClinicRole role) {
        long clinicId = lockClinicForAdministration();
        requireOtherMember(userId);
        if (jdbc.update("UPDATE clinic_memberships SET role = ? WHERE clinic_id = ? AND user_id = ?",
                role.name(), clinicId, userId) == 0) throw noMember();
    }

    @Transactional
    public void removeMember(long userId) {
        long clinicId = lockClinicForAdministration();
        requireOtherMember(userId);
        if (jdbc.update("DELETE FROM clinic_memberships WHERE clinic_id = ? AND user_id = ?", clinicId, userId) == 0) {
            throw noMember();
        }
    }

    @Transactional(readOnly = true)
    public InvitationPreview preview(String token, Authentication authentication) {
        Invitation invitation = findUsableInvitation(token, false);
        Account account = findAccount(invitation.email());
        String state;
        if (authentication != null && !matchesAccount(authentication, invitation.email())) {
            state = "SWITCH_ACCOUNT";
        } else if (account == null) {
            state = "NEW_ACCOUNT";
        } else {
            state = authentication == null ? "SIGN_IN" : "ACCEPT";
        }
        return new InvitationPreview(invitation.clinicName(), invitation.email(), invitation.role(), state);
    }

    @Transactional
    public long accept(String token, String name, String password, Authentication authentication) {
        Invitation invitation = findUsableInvitation(token, true);
        Account account = findAccount(invitation.email());
        long userId;
        if (authentication != null) {
            if (!matchesAccount(authentication, invitation.email()) || account == null || !account.active()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Inicia sesión con la cuenta del correo invitado.");
            }
            userId = account.id();
        } else {
            if (account != null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Esa cuenta ya existe. Inicia sesión para aceptar.");
            }
            if (name == null || name.trim().length() < 2 || password == null || password.length() < 10
                    || password.getBytes(StandardCharsets.UTF_8).length > 72) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Ingresa tu nombre y una contraseña de al menos 10 caracteres y hasta 72 bytes.");
            }
            List<Long> created = jdbc.query("""
                    INSERT INTO app_users (full_name, email, password_hash) VALUES (?, ?, ?)
                    ON CONFLICT DO NOTHING RETURNING id
                    """, (rs, index) -> rs.getLong("id"), name.trim(), invitation.email(), passwordEncoder.encode(password));
            if (created.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Esa cuenta ya existe. Inicia sesión para aceptar.");
            }
            userId = created.getFirst();
        }
        jdbc.update("""
                INSERT INTO clinic_memberships (user_id, clinic_id, role) VALUES (?, ?, ?)
                ON CONFLICT (user_id, clinic_id) DO NOTHING
                """, userId, invitation.clinicId(), invitation.role().name());
        jdbc.update("UPDATE clinic_invitations SET accepted_at = NOW() WHERE id = ?", invitation.id());
        return invitation.clinicId();
    }

    private long lockClinicForAdministration() {
        long clinicId = context.clinicId();
        jdbc.queryForObject("SELECT id FROM clinics WHERE id = ? FOR NO KEY UPDATE", Long.class, clinicId);
        context.requireRole(ClinicRole.CLINIC_ADMIN);
        return clinicId;
    }

    private void requireOtherMember(long userId) {
        if (context.userId() == userId) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Otra persona administradora debe cambiar tu acceso.");
        }
    }

    private Invitation findUsableInvitation(String token, boolean lock) {
        List<Invitation> rows = jdbc.query("""
                SELECT i.id, i.clinic_id, c.name, i.email, i.role, i.expires_at, i.accepted_at, i.revoked_at
                FROM clinic_invitations i JOIN clinics c ON c.id = i.clinic_id
                WHERE i.token_digest = ?
                """ + (lock ? " FOR UPDATE OF i" : ""), (rs, index) ->
                new Invitation(rs.getLong("id"), rs.getLong("clinic_id"), rs.getString("name"), rs.getString("email"),
                        ClinicRole.valueOf(rs.getString("role")), rs.getObject("expires_at", OffsetDateTime.class),
                        rs.getObject("accepted_at") != null || rs.getObject("revoked_at") != null), digest(token));
        if (rows.isEmpty() || rows.getFirst().closed() || !rows.getFirst().expiresAt().isAfter(OffsetDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "La invitación venció, se revocó o ya fue utilizada.");
        }
        return rows.getFirst();
    }

    private Account findAccount(String email) {
        return jdbc.query("SELECT id, active FROM app_users WHERE lower(btrim(email)) = ?",
                (rs, index) -> new Account(rs.getLong("id"), rs.getBoolean("active")), email).stream().findFirst().orElse(null);
    }

    private static boolean matchesAccount(Authentication authentication, String email) {
        return authentication.isAuthenticated() && authentication.getName().equalsIgnoreCase(email);
    }

    private static String digest(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    private static ResponseStatusException noMember() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Integrante no encontrado en esta clínica.");
    }

    public record Member(long userId, String name, String email, ClinicRole role) { }
    public record PendingInvitation(long id, String email, ClinicRole role, OffsetDateTime expiresAt) { }
    public record IssuedInvitation(long id, String email, ClinicRole role, OffsetDateTime expiresAt, String token) { }
    public record Team(long currentUserId, List<Member> members, List<PendingInvitation> invitations) { }
    public record InvitationPreview(String clinicName, String email, ClinicRole role, String state) { }
    private record Account(long id, boolean active) { }
    private record Invitation(long id, long clinicId, String clinicName, String email, ClinicRole role,
                              OffsetDateTime expiresAt, boolean closed) { }
}
