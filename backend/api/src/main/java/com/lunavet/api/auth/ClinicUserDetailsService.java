package com.lunavet.api.auth;

import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
@Profile("local")
public class ClinicUserDetailsService implements UserDetailsService {

    private final JdbcTemplate jdbcTemplate;

    public ClinicUserDetailsService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        List<UserDetails> users = jdbcTemplate.query("""
                SELECT email, password_hash, active
                FROM app_users
                WHERE lower(btrim(email)) = lower(btrim(?))
                """, (rs, rowNum) -> User.withUsername(rs.getString("email"))
                .password(rs.getString("password_hash"))
                .authorities("ROLE_CLINIC_USER")
                .disabled(!rs.getBoolean("active"))
                .build(), username);
        if (users.isEmpty()) {
            throw new UsernameNotFoundException("Cuenta no encontrada.");
        }
        return users.getFirst();
    }
}
