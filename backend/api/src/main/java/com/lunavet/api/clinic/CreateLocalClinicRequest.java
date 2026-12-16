package com.lunavet.api.clinic;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateLocalClinicRequest(
        @NotBlank @Size(max = 120) String name,
        @Size(max = 80) String timezone) {
}
