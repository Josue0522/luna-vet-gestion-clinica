package com.lunavet.api.appointments;

import java.time.LocalTime;

public record BusinessHoursPeriodResponse(
        long id,
        int dayOfWeek,
        LocalTime opensAt,
        LocalTime closesAt) {
}
