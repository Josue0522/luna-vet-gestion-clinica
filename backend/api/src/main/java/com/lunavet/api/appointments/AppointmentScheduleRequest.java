package com.lunavet.api.appointments;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalTime;

public record AppointmentScheduleRequest(
        @NotNull LocalDate appointmentDate,
        @NotNull LocalTime appointmentTime) {
}
