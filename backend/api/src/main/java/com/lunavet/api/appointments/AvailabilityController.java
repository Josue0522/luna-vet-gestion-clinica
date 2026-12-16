package com.lunavet.api.appointments;

import java.time.LocalDate;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("local")
@RequestMapping("/api/v1/availability")
public class AvailabilityController {

    private final AppointmentSchedulingService schedulingService;

    public AvailabilityController(AppointmentSchedulingService schedulingService) {
        this.schedulingService = schedulingService;
    }

    @GetMapping
    public AvailabilityResponse find(
            @RequestParam LocalDate date,
            @RequestParam String serviceName,
            @RequestParam(required = false) Long excludingAppointmentId) {
        return schedulingService.availability(date, serviceName, excludingAppointmentId);
    }
}
