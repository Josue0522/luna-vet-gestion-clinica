package com.lunavet.api.appointments;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record AppointmentStatusRequest(
        @NotBlank @Pattern(regexp = "^(Pendiente|Confirmada|En consulta|Completada|Cancelada)$") String status) {
}
