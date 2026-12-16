package com.lunavet.api.clinic;

import jakarta.validation.constraints.Positive;

public record SelectLocalClinicRequest(@Positive long clinicId) {
}
