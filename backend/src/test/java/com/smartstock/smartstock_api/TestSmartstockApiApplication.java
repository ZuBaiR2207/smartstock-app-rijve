package com.smartstock.smartstock_api;

import org.springframework.boot.SpringApplication;

public class TestSmartstockApiApplication {

	public static void main(String[] args) {
		SpringApplication.from(SmartstockApiApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
