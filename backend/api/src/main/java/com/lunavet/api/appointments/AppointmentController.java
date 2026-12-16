package com.lunavet.api.appointments;

import jakarta.validation.Valid;
import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("local")
@RequestMapping("/api/v1/appointments")
public class AppointmentController {

    private final AppointmentService appointmentService;

    public AppointmentController(AppointmentService appointmentService) {
        this.appointmentService = appointmentService;
    }

    @GetMapping
    public List<AppointmentResponse> findAll(
            @RequestParam LocalDate from,
            @RequestParam LocalDate to) {
        return appointmentService.findAll(from, to);
    }

    @PostMapping
    public ResponseEntity<AppointmentResponse> create(@Valid @RequestBody AppointmentRequest request) {
        AppointmentResponse appointment = appointmentService.create(request);
        return ResponseEntity.created(URI.create("/api/v1/appointments/" + appointment.id())).body(appointment);
    }

    @PostMapping("/book")
    public ResponseEntity<AppointmentResponse> book(@Valid @RequestBody AppointmentRequest request) {
        AppointmentResponse appointment = appointmentService.book(request);
        return ResponseEntity.created(URI.create("/api/v1/appointments/" + appointment.id())).body(appointment);
    }

    @PatchMapping("/{id}/schedule")
    public AppointmentResponse reschedule(
            @PathVariable long id,
            @Valid @RequestBody AppointmentScheduleRequest request) {
        return appointmentService.reschedule(id, request);
    }

    @PatchMapping("/{id}/status")
    public AppointmentResponse updateStatus(
            @PathVariable long id,
            @Valid @RequestBody AppointmentStatusRequest request) {
        return appointmentService.updateStatus(id, request);
    }
}
