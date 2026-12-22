package com.lunavet.api.clinic;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Provides the clinic scope. Production must derive it from an authenticated membership. */
public interface ClinicContext {

    long clinicId();

    long userId();

    ClinicRole role();

    default void requireRole(ClinicRole... allowedRoles) {
        ClinicRole currentRole = role();
        for (ClinicRole allowed : allowedRoles) {
            if (currentRole == allowed) return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tu rol no permite esta operación en la clínica activa.");
    }
}
