package com.lunavet.api.appointments;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalTime;

public record BusinessHoursPeriodRequest(
        @Min(1) @Max(7) int dayOfWeek,
        @NotNull LocalTime opensAt,
        @NotNull LocalTime closesAt) {
}
