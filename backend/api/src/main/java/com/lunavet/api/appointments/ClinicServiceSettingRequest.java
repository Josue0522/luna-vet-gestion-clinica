package com.lunavet.api.appointments;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ClinicServiceSettingRequest(
        @NotBlank @Size(max = 180) String name,
        @Min(5) @Max(480) int durationMinutes) {
}
