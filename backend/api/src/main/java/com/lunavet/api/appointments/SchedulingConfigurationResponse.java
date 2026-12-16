package com.lunavet.api.appointments;

import java.util.List;

public record SchedulingConfigurationResponse(
        boolean configured,
        int slotStepMinutes,
        int defaultDurationMinutes,
        List<BusinessHoursPeriodResponse> businessHours,
        List<ClinicServiceSettingResponse> services) {
}
