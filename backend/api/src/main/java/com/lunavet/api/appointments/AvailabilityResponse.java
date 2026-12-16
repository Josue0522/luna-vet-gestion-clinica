package com.lunavet.api.appointments;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record AvailabilityResponse(
        LocalDate date,
        String serviceName,
        int durationMinutes,
        List<LocalTime> availableTimes) {
}
