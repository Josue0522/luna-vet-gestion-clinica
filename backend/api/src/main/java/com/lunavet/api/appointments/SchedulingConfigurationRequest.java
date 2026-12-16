package com.lunavet.api.appointments;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record SchedulingConfigurationRequest(
        @Min(5) @Max(60) int slotStepMinutes,
        @Min(5) @Max(480) int defaultDurationMinutes,
        @NotEmpty List<@Valid BusinessHoursPeriodRequest> businessHours,
        @NotEmpty List<@Valid ClinicServiceSettingRequest> services) {
}
