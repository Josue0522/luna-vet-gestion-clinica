package com.lunavet.api.clinic;

/** Provides the clinic scope. Production must derive it from an authenticated membership. */
public interface ClinicContext {

    long clinicId();

    long userId();
}
