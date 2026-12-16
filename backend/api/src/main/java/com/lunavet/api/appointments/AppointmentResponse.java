package com.lunavet.api.appointments;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

public record AppointmentResponse(
        long id,
        long petId,
        LocalDate appointmentDate,
        LocalTime appointmentTime,
        Integer sourceTurn,
        String petName,
        String species,
        String breed,
        String ownerName,
        String ownerPhone,
        String serviceName,
        String status,
        BigDecimal price,
        String observations) {
}
