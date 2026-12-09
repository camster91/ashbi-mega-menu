<?php
/**
 * Ashbi UI kit: the shared list of looks and corner options (1.1.0).
 *
 * Built for one plugin by kit/build.js: "abmmk" is the plugin's prefix and
 * "ashbi-mega-menu" its text domain, so the labels translate with the plugin and
 * two Ashbi plugins on one site never share these functions.
 *
 * Every setting, block, widget, shortcode and Studio reads this list. To add
 * a look, add it here and in front.css, then rebuild every plugin's kit.
 */

if ( ! defined( 'ABSPATH' ) && ! defined( 'ASHBI_KIT_TEST' ) ) {
	exit;
}

if ( ! function_exists( 'abmmk_kit_looks' ) ) {
	/**
	 * Every look, in display order.
	 *
	 * @return array<string, array{label: string, hint: string}>
	 */
	function abmmk_kit_looks() {
		return array(
			'minimal'   => array( 'label' => __( 'Minimal', 'ashbi-mega-menu' ), 'hint' => __( 'Hairlines, no shadow', 'ashbi-mega-menu' ) ),
			'editorial' => array( 'label' => __( 'Editorial', 'ashbi-mega-menu' ), 'hint' => __( 'Big type, rules', 'ashbi-mega-menu' ) ),
			'bold'      => array( 'label' => __( 'Bold', 'ashbi-mega-menu' ), 'hint' => __( 'Accent cards', 'ashbi-mega-menu' ) ),
			'glass'     => array( 'label' => __( 'Glass', 'ashbi-mega-menu' ), 'hint' => __( 'Soft, layered', 'ashbi-mega-menu' ) ),
			'glow'      => array( 'label' => __( 'Glow', 'ashbi-mega-menu' ), 'hint' => __( 'Deep surfaces, soft light', 'ashbi-mega-menu' ) ),
			'brutal'    => array( 'label' => __( 'Brutal', 'ashbi-mega-menu' ), 'hint' => __( 'Thick lines, hard shadow', 'ashbi-mega-menu' ) ),
			'aura'      => array( 'label' => __( 'Aura', 'ashbi-mega-menu' ), 'hint' => __( 'Soft colour, round corners', 'ashbi-mega-menu' ) ),
		);
	}
}

if ( ! function_exists( 'abmmk_kit_corners' ) ) {
	/**
	 * Corner options. The empty value keeps the look's own corners.
	 *
	 * @return array<string, string>
	 */
	function abmmk_kit_corners() {
		return array(
			''      => __( 'Look default', 'ashbi-mega-menu' ),
			'sharp' => __( 'Sharp', 'ashbi-mega-menu' ),
			'soft'  => __( 'Soft', 'ashbi-mega-menu' ),
			'round' => __( 'Round', 'ashbi-mega-menu' ),
		);
	}
}

if ( ! function_exists( 'abmmk_kit_sanitize_look' ) ) {
	/**
	 * A known look, or the fallback.
	 *
	 * @param mixed  $value    Raw value.
	 * @param string $fallback Returned for anything unknown (may be '').
	 * @return string
	 */
	function abmmk_kit_sanitize_look( $value, $fallback = 'minimal' ) {
		return is_string( $value ) && '' !== $value && array_key_exists( $value, abmmk_kit_looks() ) ? $value : $fallback;
	}
}

if ( ! function_exists( 'abmmk_kit_sanitize_corners' ) ) {
	/**
	 * A known corner option, or '' (look default).
	 *
	 * @param mixed $value Raw value.
	 * @return string
	 */
	function abmmk_kit_sanitize_corners( $value ) {
		return is_string( $value ) && array_key_exists( $value, abmmk_kit_corners() ) ? $value : '';
	}
}

if ( ! function_exists( 'abmmk_kit_options' ) ) {
	/**
	 * The list as [ value, label, hint ] rows, for Studio, blocks and widgets.
	 *
	 * @param string $kind 'looks' or 'corners'.
	 * @return array<int, array{0: string, 1: string, 2: string}>
	 */
	function abmmk_kit_options( $kind ) {
		$rows = array();
		if ( 'corners' === $kind ) {
			foreach ( abmmk_kit_corners() as $value => $label ) {
				$rows[] = array( (string) $value, $label, '' );
			}
			return $rows;
		}
		foreach ( abmmk_kit_looks() as $value => $look ) {
			$rows[] = array( $value, $look['label'], $look['hint'] );
		}
		return $rows;
	}
}
